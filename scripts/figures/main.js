import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  theme: 'base',
  securityLevel: 'strict',
  htmlLabels: false,
  flowchart: { htmlLabels: false, curve: 'basis' },
  fontFamily: 'Inter, Segoe UI, Arial, sans-serif',
  themeVariables: {
    fontFamily: 'Inter, Segoe UI, Arial, sans-serif',
    fontSize: '15px',
    primaryColor: '#E3F2FD',
    primaryBorderColor: '#1565C0',
    primaryTextColor: '#0B1F33',
    secondaryColor: '#F5F8FC',
    tertiaryColor: '#FFFFFF',
    lineColor: '#5B7FA6',
    textColor: '#0B1F33',
    clusterBkg: '#F5F8FC',
    clusterBorder: '#DCE4EE',
    actorBkg: '#E3F2FD',
    actorBorder: '#1565C0',
    signalColor: '#0D47A1',
    noteBkgColor: '#FFFFFF',
    noteBorderColor: '#DCE4EE',
    labelBoxBkgColor: '#E3F2FD',
    altBackground: '#F5F8FC',
    compositeBackground: '#F5F8FC',
    compositeTitleBackground: '#E3F2FD',
  },
});

const status = document.getElementById('status');
const out = document.getElementById('out');

async function toPng(svgText, width, height) {
  const scale = 2;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const g = canvas.getContext('2d');
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

const list = await fetch('/diagrams.json').then((r) => r.json());
let done = 0;
for (const d of list) {
  try {
    const { svg } = await mermaid.render(`m-${d.name}`, d.code);
    const box = document.createElement('div');
    box.className = 'fig';
    box.innerHTML = svg;
    out.append(box);
    const el = box.querySelector('svg');
    const { width, height } = el.getBBox();
    const vb = el.viewBox.baseVal;
    const w = vb?.width || width;
    const h = vb?.height || height;
    el.setAttribute('width', String(Math.ceil(w)));
    el.setAttribute('height', String(Math.ceil(h)));
    el.style.maxWidth = '';
    el.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const svgText = new XMLSerializer().serializeToString(el);
    const png = await toPng(svgText, w, h);
    await fetch('/save', { method: 'POST', body: JSON.stringify({ name: d.name, svg: svgText, png }) });
    done++;
  } catch (err) {
    const p = document.createElement('p');
    p.textContent = `${d.name}: ${err.message}`;
    out.append(p);
  }
}
status.textContent = `done ${done}/${list.length}`;
