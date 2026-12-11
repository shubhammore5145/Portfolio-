import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase/config';

window.__sendContactMessage = async (name, email, message) => {
  if (!isFirebaseConfigured || !db) {
    await new Promise((resolve) => setTimeout(resolve, 900));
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
