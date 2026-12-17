const HEX_3_RE = /^[0-9a-fA-F]{3}$/;
const HEX_6_RE = /^[0-9a-fA-F]{6}$/;
const FULL_HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export const PALETTE_30 = [
  { code: 'C-01', name: 'Negro Vuné', hex: '#1E1E1E' },
  { code: 'C-02', name: 'Grafito', hex: '#3D3A36' },
  { code: 'C-03', name: 'Piedra Cálida', hex: '#6B655E' },
  { code: 'C-04', name: 'Lino Oscuro', hex: '#9A9287' },
  { code: 'C-05', name: 'Marrón Tierra', hex: '#5B3321' },
  { code: 'C-06', name: 'Roble Tostado', hex: '#7C4930' },
  { code: 'C-07', name: 'Café Suave', hex: '#9E6B4F' },
  { code: 'C-08', name: 'Naranja Vuné', hex: '#BC5727' },
  { code: 'C-09', name: 'Terracota', hex: '#D47148' },
  { code: 'C-10', name: 'Durazno', hex: '#E49B74' },
  { code: 'C-11', name: 'Ámbar', hex: '#B87A1E' },
  { code: 'C-12', name: 'Mostaza Ocre', hex: '#C89B3C' },
  { code: 'C-13', name: 'Trigo', hex: '#DEC06F' },
  { code: 'C-14', name: 'Oliva Profundo', hex: '#4A502D' },
  { code: 'C-15', name: 'Verde Oliva', hex: '#6E7548' },
  { code: 'C-16', name: 'Salvia Vuné', hex: '#979E6C' },
  { code: 'C-17', name: 'Musgo Claro', hex: '#B8BF92' },
  { code: 'C-18', name: 'Bosque', hex: '#2D6A4F' },
  { code: 'C-19', name: 'Turquesa Sur', hex: '#2B8A8E' },
  { code: 'C-20', name: 'Petróleo', hex: '#1E5B70' },
  { code: 'C-21', name: 'Celeste Vuné', hex: '#32C8E1' },
  { code: 'C-22', name: 'Cielo Claro', hex: '#86DCEB' },
  { code: 'C-23', name: 'Azul Acero', hex: '#3C6E91' },
  { code: 'C-24', name: 'Índigo Tinta', hex: '#39487A' },
  { code: 'C-25', name: 'Lavanda', hex: '#7E74B3' },
  { code: 'C-26', name: 'Ciruela', hex: '#6E3562' },
  { code: 'C-27', name: 'Bordó Vuné', hex: '#A1315B' },
  { code: 'C-28', name: 'Frambuesa', hex: '#C44D78' },
  { code: 'C-29', name: 'Rosa Antiguo', hex: '#D982A3' },
  { code: 'C-30', name: 'Rosa Vuné', hex: '#EFBDF9' },
];

export function normalizeHex(value) {
  if (typeof value !== 'string') return null;
  const clean = value.trim().replace(/^#/, '');
  if (HEX_3_RE.test(clean)) {
    return `#${clean.split('').map((ch) => `${ch}${ch}`).join('').toUpperCase()}`;
  }
  if (HEX_6_RE.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return null;
}

export function isValidHex(value) {
  return typeof value === 'string' && FULL_HEX_RE.test(value.trim());
}
