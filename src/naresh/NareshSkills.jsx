import { useState, useCallback, useEffect } from 'react';
import { Keyboard, LayoutGrid } from 'lucide-react';
import Keyboard3D from './Keyboard3D';
import { NARESH_SKILLS } from './nareshData';

export default function NareshSkills() {
  const [activeSkill, setActiveSkill] = useState(null);
  const [viewMode, setViewMode] = useState('3d'); // '3d' | 'grid'
  const [webglFailed, setWebglFailed] = useState(false);

  const handleFallback = useCallback(() => {
    setWebglFailed(true);
    setViewMode('grid');
  }, []);

  useEffect(() => {
    // Re-sync parent 3D scroll section offsets whenever layout height changes
    const t = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 120);
    return () => clearTimeout(t);
  }, [viewMode]);

  const show3D = viewMode === '3d' && !webglFailed;

  return (
    <div className="nk-skills-section" id="nk-skills">
      {/* Header matching Naresh Khatri 3D portfolio */}
      <div className="nk-skills-header">
        <div className="nk-eyebrow">
          <hr />
          <h5>Tech Stack</h5>
        </div>
        <div className="nk-skills-title-row">
          <div>
            <h2 className="nk-section-title">Skills</h2>
            <p className="nk-skills-hint">
              {show3D ? '(hint: hover, tap, or press a key)' : 'Tools & technologies I build with'}
            </p>
          </div>

          {!webglFailed && (
            <div className="nk-view-toggle" role="tablist" aria-label="Skills display mode">
              <button
                type="button"
                className={`nk-toggle-btn ${viewMode === '3d' ? 'active' : ''}`}
                onClick={() => setViewMode('3d')}
              >
                <Keyboard size={16} />
                <span>3D Keyboard</span>
              </button>
              <button
                type="button"
                className={`nk-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
              >
                <LayoutGrid size={16} />
                <span>Keycap Grid</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Open Naresh Khatri 3D Keyboard Stage with in-scene 3D floating typography */}
      {show3D && (
        <div className="nk-keyboard-open-stage">
          <div id="nk-keyboard-anchor" className="nk-keyboard-anchor" />
        </div>
      )}

      {!webglFailed && (
        <Keyboard3D
          skills={NARESH_SKILLS}
          activeSkill={activeSkill}
          onActiveChange={setActiveSkill}
          onFallback={handleFallback}
          hidden={!show3D}
        />
      )}

      {/* Accessible skill list (sr-only in 3D mode, visual glowing cards in Keycap Grid mode) */}
      {!show3D ? (
        <ul className="nk-skills-grid">
          {NARESH_SKILLS.map((skill) => (
            <li
              key={skill.name}
              style={{ '--skill': skill.color }}
              className="nk-skill-card"
              onMouseEnter={() => setActiveSkill(skill)}
              onMouseLeave={() => setActiveSkill(null)}
            >
              <span
                aria-hidden="true"
                className="nk-skill-card-glow"
                style={{ background: skill.color }}
              />
              <img
                src={skill.icon}
                alt={skill.label}
                width={44}
                height={44}
                loading="lazy"
                className="nk-skill-card-icon"
              />
              <span className="nk-skill-card-label">{skill.label}</span>
              <span className="nk-skill-card-desc">{skill.shortDescription}</span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="nk-sr-only">
          {NARESH_SKILLS.map((skill) => (
            <li key={skill.name}>
              {skill.label}: {skill.shortDescription}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
