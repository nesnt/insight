import { useEffect, useRef } from 'react';
import { LocalGazeMonitor } from '../services/gazeMonitor';
import { useSessionStore } from '../store/sessionStore';

/**
 * Headless controller that activates the local 1 FPS camera gaze monitor
 * ONLY while enableGazeDetection is ON, Pomodoro is running, and phase is focus.
 */
export function GazeMonitorController() {
  const enableGazeDetection = useSessionStore(
    (s) => s.settings.enableGazeDetection ?? false
  );
  const pomodoroRunning = useSessionStore((s) => s.pomodoroRunning);
  const pomodoroPhase = useSessionStore((s) => s.pomodoroPhase);
  const setGazeState = useSessionStore((s) => s.setGazeState);

  const shouldRun =
    enableGazeDetection && pomodoroRunning && pomodoroPhase === 'focus';
  const monitorRef = useRef<LocalGazeMonitor | null>(null);

  useEffect(() => {
    if (!shouldRun) {
      if (monitorRef.current) {
        monitorRef.current.stop();
        monitorRef.current = null;
      }
      setGazeState('off', null);
      return;
    }

    const monitor = new LocalGazeMonitor();
    monitorRef.current = monitor;

    void monitor.start({
      onStatus: (status) => {
        setGazeState(status, null);
      },
      onError: (message) => {
        setGazeState('error', message);
      },
    });

    return () => {
      monitor.stop();
      if (monitorRef.current === monitor) {
        monitorRef.current = null;
      }
    };
  }, [shouldRun, setGazeState]);

  return null;
}
