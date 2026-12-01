// Stand-in images for driver documents in the demo data. Real drivers upload
// photos; seeded drivers get a plain drawn card instead.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const DOCUMENT_KINDS = [
  { kind: 'license', label: 'Driving license' },
  { kind: 'truck', label: 'Truck license' },
];

export function documentImage({ title, name, number, expires }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300">
<rect width="480" height="300" rx="18" fill="#F5F8FC"/>
<rect x="1" y="1" width="478" height="298" rx="17" fill="none" stroke="#DCE4EE" stroke-width="2"/>
<path d="M18 0h444a18 18 0 0 1 18 18v42H0V18A18 18 0 0 1 18 0z" fill="#1565C0"/>
<text x="28" y="38" font-family="Inter, Arial, sans-serif" font-size="20" font-weight="600" fill="#FFFFFF">${esc(title)}</text>
<rect x="28" y="86" width="112" height="140" rx="10" fill="#E3F2FD"/>
<circle cx="84" cy="138" r="26" fill="#BBDEFB"/>
<path d="M44 222c4-30 20-44 40-44s36 14 40 44z" fill="#BBDEFB"/>
<g font-family="Inter, Arial, sans-serif" fill="#0B1F33">
<text x="164" y="104" font-size="13" fill="#536377">Name</text>
<text x="164" y="126" font-size="19" font-weight="600">${esc(name)}</text>
<text x="164" y="160" font-size="13" fill="#536377">Number</text>
<text x="164" y="182" font-size="19" font-weight="600">${esc(number)}</text>
<text x="164" y="216" font-size="13" fill="#536377">Valid until</text>
<text x="164" y="238" font-size="19" font-weight="600">${esc(expires)}</text>
</g>
<rect x="28" y="258" width="424" height="10" rx="5" fill="#DCE4EE"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
