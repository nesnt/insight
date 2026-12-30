import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';
import type { GazeStatus } from '../types/lensa';

const WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const FACE_LANDMARKER_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export interface GazeMonitorCallbacks {
  onStatus: (status: GazeStatus) => void;
  onError: (message: string) => void;
}

/**
 * Estimates whether the user is facing the screen using lightweight
 * 2D facial landmark ratios (1 FPS, 320x240).
 *
 * Key MediaPipe FaceMesh indices:
 *   1   = nose tip
 *   10  = forehead top
 *   152 = chin bottom
 *   234 = left cheek edge
 *   454 = right cheek edge
 */
function getBlendshapeScore(
  blendshapes: Array<{ categoryName: string; score: number }> | undefined,
  name: string
): number {
  if (!blendshapes) return 0;
  const hit = blendshapes.find((b) => b.categoryName === name);
  return hit ? hit.score : 0;
}

function classifyPoseAndGaze(
  landmarks: Array<{ x: number; y: number; z: number }>,
  blendshapes?: Array<{ categoryName: string; score: number }>
): GazeStatus {
  const nose = landmarks[1];
  const top = landmarks[10];
  const chin = landmarks[152];
  const left = landmarks[234];
  const right = landmarks[454];

  if (!nose || !top || !chin || !left || !right) {
    return 'no_face';
  }

  // 1) Eye gaze detection via MediaPipe blendshapes (catches eye-only glance at phone)
  const lookDown =
    (getBlendshapeScore(blendshapes, 'eyeLookDownLeft') +
      getBlendshapeScore(blendshapes, 'eyeLookDownRight')) /
    2;
  const lookUp =
    (getBlendshapeScore(blendshapes, 'eyeLookUpLeft') +
      getBlendshapeScore(blendshapes, 'eyeLookUpRight')) /
    2;
  const lookLeft =
    (getBlendshapeScore(blendshapes, 'eyeLookOutLeft') +
      getBlendshapeScore(blendshapes, 'eyeLookInRight')) /
    2;
  const lookRight =
    (getBlendshapeScore(blendshapes, 'eyeLookInLeft') +
      getBlendshapeScore(blendshapes, 'eyeLookOutRight')) /
    2;

  if (lookDown > 0.42) {
    return 'looking_down';
  }
  if (lookUp > 0.52 || lookLeft > 0.55 || lookRight > 0.55) {
    return 'looking_away';
  }

  // 2) Head pose fallback via 2D facial landmark ratios
  const faceWidth = Math.max(0.001, Math.abs(right.x - left.x));
  const faceHeight = Math.max(0.001, Math.abs(chin.y - top.y));

  const midX = (left.x + right.x) / 2;
  const yawRatio = (nose.x - midX) / faceWidth;

  const midY = (top.y + chin.y) / 2;
  const pitchRatio = (nose.y - midY) / faceHeight;

  if (Math.abs(yawRatio) > 0.18) {
    return 'looking_away';
  }

  if (pitchRatio > 0.14) {
    return 'looking_down';
  }

  if (pitchRatio < -0.16) {
    return 'looking_away';
  }

  return 'focused';
}

export class LocalGazeMonitor {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private landmarker: FaceLandmarker | null = null;
  private intervalId: number | null = null;
  private lastVideoTime = -1;
  private stopped = false;

  async start(callbacks: GazeMonitorCallbacks): Promise<void> {
    this.stopped = false;
    callbacks.onStatus('loading');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      callbacks.onStatus('error');
      callbacks.onError('Kamera tidak tersedia pada perangkat ini.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320 },
          height: { ideal: 240 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (this.stopped) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      this.stream = stream;
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.width = 320;
      video.height = 240;
      await video.play();
      this.video = video;

      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      if (this.stopped) {
        this.stop();
        return;
      }

      let landmarker: FaceLandmarker;
      try {
        landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: false,
        });
      } catch {
        // Fallback to CPU delegate when GPU WebGL is unavailable
        landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: false,
        });
      }

      if (this.stopped) {
        landmarker.close();
        this.stop();
        return;
      }

      this.landmarker = landmarker;
      callbacks.onStatus('focused');

      // Sample at 1 FPS to keep CPU/GPU and battery usage low.
      this.intervalId = window.setInterval(() => {
        if (this.stopped || !this.video || !this.landmarker) return;
        if (this.video.readyState < 2) return;
        if (this.video.currentTime === this.lastVideoTime) return;
        this.lastVideoTime = this.video.currentTime;

        try {
          const result = this.landmarker.detectForVideo(this.video, performance.now());
          const firstFace = result.faceLandmarks?.[0];
          if (!firstFace || firstFace.length === 0) {
            callbacks.onStatus('no_face');
            return;
          }
          const blendshapes = result.faceBlendshapes?.[0]?.categories;
          callbacks.onStatus(classifyPoseAndGaze(firstFace, blendshapes));
        } catch {
          // Skip transient frame errors
        }
      }, 1000);
    } catch (err) {
      this.stop();
      const raw = err instanceof Error ? err.message : 'Gagal mengakses kamera.';
      const friendly =
        raw.toLowerCase().includes('denied') || raw.toLowerCase().includes('permission')
          ? 'Izin kamera ditolak.'
          : raw.toLowerCase().includes('notfound') || raw.toLowerCase().includes('requested device')
          ? 'Kamera tidak ditemukan.'
          : `Gagal memuat deteksi tatapan: ${raw}`;
      callbacks.onStatus('error');
      callbacks.onError(friendly);
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore close error
      }
      this.landmarker = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }
    this.lastVideoTime = -1;
  }
}
