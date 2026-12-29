// Nur zum Ausprobieren: Welche Zusammenstellung nimmt WhatsApp an? Kommt danach wieder weg.
'use strict';
(async () => {
  const s = document.getElementById('s'), text = 'Wie das Wasser\nGruppenlied, Gottesdienst vom 19.03.2023, Sonntag';
  const hole = async (n, name, type) => { const r = await fetch(n); if (!r.ok) throw new Error(n); return new File([await r.blob()], name, { type }); };
  try {
    const [m4a, mp3, bild] = await Promise.all([hole('ton.m4a', 'Wie das Wasser.m4a', 'audio/x-m4a'), hole('ton.mp3', 'Wie das Wasser.mp3', 'audio/mpeg'), hole('bild.jpg', 'Wie das Wasser.jpg', 'image/jpeg')]);
    const txt = new File([text], 'Wie das Wasser.txt', { type: 'text/plain' });
    const proben = [['Bild + Audio, mit Text', { files: [bild, m4a], text }], ['Audio + Bild, mit Text', { files: [m4a, bild], text }], ['Audio + Bild, ohne Text', { files: [m4a, bild] }], ['Bild + MP3, mit Text', { files: [bild, mp3], text }], ['Audio + Textdatei', { files: [m4a, txt] }]];
    proben.forEach(([was, x], i) => {
      const b = document.createElement('button'); b.textContent = (i + 1) + '. ' + was; document.getElementById('k').append(b);
      b.onclick = async () => {
        try { if (!navigator.canShare || !navigator.canShare(x)) throw new Error('kann das Gerät nicht'); await navigator.share(x); s.textContent = 'Probe ' + (i + 1) + ' übergeben.'; }
        catch (e) { s.textContent = 'Probe ' + (i + 1) + ': ' + (e.name === 'AbortError' ? 'abgebrochen' : e.name + ', ' + e.message); }
      };
    });
    s.textContent = 'Bereit.';
  } catch (e) { s.textContent = 'Laden hat nicht geklappt: ' + e.message; }
})();
