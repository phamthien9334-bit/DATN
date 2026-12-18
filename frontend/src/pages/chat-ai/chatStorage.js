const SESSIONS_KEY = 'cassava_chat_sessions';
const MAX_IMAGE_SIDE = 1280;

export const loadSessions = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSIONS_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

const tryToStore = (sessions) => {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    return true;
  } catch {
    return false;
  }
};

const withoutImages = (session) => ({
  ...session,
  messages: session.messages.map((message) => ({ ...message, image: undefined })),
});

// Browser storage is small (about 5 MB). When it is full, give up stored
// images first and then the oldest conversations; never throw.
export const saveSessions = (sessions) => {
  if (tryToStore(sessions)) return;
  for (let kept = 1; kept >= 0; kept -= 1) {
    if (tryToStore(sessions.map((session, index) => (index < kept ? session : withoutImages(session))))) return;
  }
  for (let count = sessions.length - 1; count > 0; count -= 1) {
    if (tryToStore(sessions.slice(0, count).map(withoutImages))) return;
  }
};

// Shrink a photo before it is sent and stored. Rejects files that are not images.
export const shrinkImage = async (file) => {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
};
