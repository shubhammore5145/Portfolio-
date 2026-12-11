import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, X, CheckCircle2 } from 'lucide-react';
import ScrollingPreview from './ScrollingPreview';
import { FloatingDock } from './FloatingDock';
import { NARESH_PROJECTS } from './nareshData';

export default function NareshProjects() {
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 150);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    document.body.dataset.nkModalOpen = selectedProject ? 'true' : '';
    if (!selectedProject) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedProject(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.dataset.nkModalOpen = '';
    };
  }, [selectedProject]);

  return (
    <div className="nk-projects-section" id="nk-projects">
      <div className="nk-projects-grid">
        {NARESH_PROJECTS.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onSelect={() => setSelectedProject(project)}
          />
        ))}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedProject && (
              <ProjectDialog
                project={selectedProject}
                onClose={() => setSelectedProject(null)}
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

function ProjectCard({ project, onSelect }) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <button
      type="button"
      className="nk-project-card-btn"
      onClick={onSelect}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
    >
      <div className="nk-project-card">
        <ScrollingPreview
          src={project.src}
          alt={project.title}
          isHovered={isHovered}
        />
        <div className="nk-project-card-overlay">
          <div className="nk-project-card-meta">
            <h3 className="nk-project-card-title">{project.title}</h3>
            <span className="nk-project-card-badge">{project.category}</span>
          </div>
        </div>
      </div>
    </button>
  );
}

function ProjectDialog({ project, onClose }) {
  return (
    <motion.div
      className="nk-modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
    >
      <motion.div
        className="nk-modal-shell"
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 18 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="nk-modal-header">
          <div className="nk-modal-title-group">
            <h4 className="nk-modal-title">{project.title}</h4>
            <span className="nk-modal-category-pill">{project.category}</span>
          </div>

          <div className="nk-modal-actions">
            {project.github && project.github !== '#' && (
              <a
                href={project.github}
                target="_blank"
                rel="noopener noreferrer"
                className="nk-modal-source-link"
              >
                Source
              </a>
            )}
            {project.live && project.live !== '#' && (
              <a
                href={project.live}
                target="_blank"
                rel="noopener noreferrer"
                className="nk-modal-visit-btn"
              >
                <span>Visit</span>
                <ArrowUpRight size={15} />
              </a>
            )}
            <button
              type="button"
              className="nk-modal-close-btn"
              onClick={onClose}
              aria-label="Close project details"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="nk-modal-body">
          {/* Tech Stack FloatingDock */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="nk-modal-docks"
          >
            {project.skills.frontend?.length > 0 && (
              <div className="nk-dock-group">
                <span className="nk-dock-label">Frontend</span>
                <FloatingDock items={project.skills.frontend} />
              </div>
            )}
            {project.skills.backend?.length > 0 && (
              <div className="nk-dock-group">
                <span className="nk-dock-label">Backend &amp; Data</span>
                <FloatingDock items={project.skills.backend} />
              </div>
            )}
          </motion.div>

          <div className="nk-modal-divider" />

          {/* Story Content */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.14 }}
            className="nk-modal-story"
          >
            <p className="nk-modal-subtitle">{project.subtitle}</p>
            <p className="nk-modal-desc">{project.description}</p>

            <div className="nk-modal-preview-frame">
              <img
                src={project.src}
                alt={project.title}
                className="nk-modal-preview-img"
              />
            </div>

            <div className="nk-modal-columns">
              <div className="nk-modal-box">
                <h5>The Challenge</h5>
                <p>{project.problem}</p>
              </div>
              <div className="nk-modal-box">
                <h5>Architecture &amp; Solution</h5>
                <p>{project.solution}</p>
              </div>
            </div>

            {project.features?.length > 0 && (
              <div className="nk-modal-features">
                <h5>Key Highlights</h5>
                <ul>
                  {project.features.map((feat) => (
                    <li key={feat}>
                      <CheckCircle2 size={16} className="nk-feat-icon" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}
