import React from 'react';
import { createRoot } from 'react-dom/client';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase/config';
import NareshSkills from './naresh/NareshSkills';
import NareshProjects from './naresh/NareshProjects';
import Journey3D from './naresh/Journey3D';
import './naresh/naresh.css';

// Connect 3D Contact Desk form to Firebase Firestore (or clean simulated success)
window.__sendContactMessage = async (name, email, message) => {
  if (!isFirebaseConfigured || !db) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    return { status: 200 };
  }

  try {
    await addDoc(collection(db, 'messages'), {
      name,
      email,
      message,
      timestamp: serverTimestamp(),
      read: false,
    });
    return { status: 200 };
  } catch (err) {
    console.error('Error sending contact message:', err);
    return { status: 500 };
  }
};

function mountNareshSections() {
  const journeyEl = document.getElementById('nk-journey-root');
  if (journeyEl && !journeyEl.dataset.mounted) {
    journeyEl.dataset.mounted = 'true';
    createRoot(journeyEl).render(<Journey3D />);
  }

  const skillsEl = document.getElementById('nk-skills-root');
  if (skillsEl && !skillsEl.dataset.mounted) {
    skillsEl.dataset.mounted = 'true';
    createRoot(skillsEl).render(<NareshSkills />);
  }

  const projectsEl = document.getElementById('nk-projects-root');
  if (projectsEl && !projectsEl.dataset.mounted) {
    projectsEl.dataset.mounted = 'true';
    createRoot(projectsEl).render(<NareshProjects />);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountNareshSections);
} else {
  mountNareshSections();
}
