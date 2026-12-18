import { MotionConfig } from 'framer-motion';
import { useEffect, type ReactNode } from 'react';
import { Sky, TapSparkles } from '../components/ui/Effects';
import { ZoomView } from '../components/ui/Zoom';
import { Bobo } from '../screens/art';
import { useUserStore } from '../store/userStore';

/** Loads the saved game before anything is shown. */
export function Providers({ children }: { children: ReactNode }) {
  const { status, init } = useUserStore();
  useEffect(() => { void init(); }, [init]);

  if (status === 'loading') return <div className="center"><div className="floaty"><Bobo /></div><p className="dots"><i /><i /><i /></p></div>;
  if (status === 'error') {
    return (
      <div className="center">
        <Bobo />
        <p>មិនអាចបើកបានទេ។</p>
        <button className="btn" onClick={() => void init()}>សាកម្ដងទៀត</button>
      </div>
    );
  }
  return (
    <MotionConfig reducedMotion="user">
      <Sky />
      {children}
      <TapSparkles />
      <ZoomView />
    </MotionConfig>
  );
}
