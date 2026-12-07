import { motion, type HTMLMotionProps } from 'motion/react';
import type { ReactNode } from 'react';
import { motionTokens } from '../../design/tokens';

/**
 * Smooth compositor-only page entrance wrapper.
 * Keeps route transitions crisp (transform + opacity only, 200ms).
 */
export function PageTransition({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{
        duration: motionTokens.durationBase,
        ease: motionTokens.easeOutExpo,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Subtle section reveal for cards, charts, and analytical modules.
 */
interface MotionSectionProps extends HTMLMotionProps<'section'> {
  delay?: number;
  children: ReactNode;
}

export function MotionSection({
  delay = 0,
  children,
  className = '',
  ...props
}: MotionSectionProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: motionTokens.durationBase,
        delay,
        ease: motionTokens.easeOutExpo,
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.section>
  );
}

/**
 * Staggered grid/list item entrance with minimal offset for responsive feel.
 */
export function StaggerItem({
  index = 0,
  children,
  className = '',
}: {
  index?: number;
  children: ReactNode;
  className?: string;
}) {
  const cappedDelay = Math.min(index * 0.04, 0.24);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: motionTokens.durationBase,
        delay: cappedDelay,
        ease: motionTokens.easeOutExpo,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Animated horizontal progress bar using compositor-friendly scaleX transform.
 */
export function AnimatedProgressBar({
  percent,
  barClassName,
  trackClassName = 'bg-slate-200 dark:bg-[#0B1020]',
  heightClassName = 'h-2',
  markerPercent,
  markerTitle,
  ariaLabel,
}: {
  percent: number;
  barClassName: string;
  trackClassName?: string;
  heightClassName?: string;
  markerPercent?: number;
  markerTitle?: string;
  ariaLabel?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`relative ${heightClassName} w-full rounded-full overflow-hidden ${trackClassName}`}
    >
      <motion.div
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={{
          duration: 0.45,
          ease: motionTokens.easeOutExpo,
        }}
        style={{ transformOrigin: '0% 50%' }}
        className={`h-full w-full rounded-full ${barClassName}`}
      />
      {typeof markerPercent === 'number' && (
        <div
          className="absolute top-0 bottom-0 w-px bg-slate-500/45 dark:bg-white/30 pointer-events-none"
          style={{ left: `${markerPercent}%` }}
          title={markerTitle}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
