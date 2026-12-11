import { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion';

export function FloatingDock({ items = [] }) {
  const mouseX = useMotionValue(Infinity);

  return (
    <motion.div
      className="nk-dock-bar"
      onMouseMove={(e) => mouseX.set(e.clientX)}
      onMouseLeave={() => mouseX.set(Infinity)}
    >
      {items.map((item) => (
        <DockIcon key={item.title} mouseX={mouseX} item={item} />
      ))}
    </motion.div>
  );
}

function DockIcon({ mouseX, item }) {
  const ref = useRef(null);
  const [hovered, setHovered] = useState(false);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  const widthTransform = useTransform(distance, [-120, 0, 120], [40, 62, 40]);
  const heightTransform = useTransform(distance, [-120, 0, 120], [40, 62, 40]);
  const iconTransform = useTransform(distance, [-120, 0, 120], [20, 32, 20]);

  const width = useSpring(widthTransform, { mass: 0.1, stiffness: 180, damping: 14 });
  const height = useSpring(heightTransform, { mass: 0.1, stiffness: 180, damping: 14 });
  const iconSize = useSpring(iconTransform, { mass: 0.1, stiffness: 180, damping: 14 });

  return (
    <motion.div
      ref={ref}
      style={{ width, height }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="nk-dock-item"
    >
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0, y: 8, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 4, x: '-50%' }}
            className="nk-dock-tooltip"
          >
            {item.title}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div
        style={{ width: iconSize, height: iconSize }}
        className="nk-dock-icon-wrap"
      >
        <img src={item.icon} alt={item.title} className="nk-dock-icon-img" />
      </motion.div>
    </motion.div>
  );
}
