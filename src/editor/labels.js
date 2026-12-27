import { h, render } from 'vue';
import {
  Coffee,
  Leaf,
  Sprout,
  Heart,
  Star,
  Flame,
  Sun,
  Snowflake,
  Apple,
  Cherry,
  Fish,
  Milk,
  Scissors,
  Package,
  Plug,
  Zap,
  Wrench,
  Lightbulb,
  Book,
  House,
  Key,
  Shirt,
  Cat,
  PawPrint,
  Pill,
  PillBottle,
  Syringe,
  Stethoscope,
  Thermometer,
  HeartPulse,
  Bandage,
  Cross,
  Hospital,
  Ambulance,
  Tablets,
  BriefcaseMedical,
  TriangleAlert,
  OctagonAlert,
  Skull,
  Biohazard,
  Radiation,
  Bomb,
  ShieldAlert,
  Hand,
  FireExtinguisher,
  FlaskConical,
  Tag,
  Box,
} from '@lucide/vue';
export const iconGroups = {
  Medicine: {
    Pill,
    'Pill bottle': PillBottle,
    Tablets,
    Syringe,
    Bandage,
    Thermometer,
    Stethoscope,
    'Heart pulse': HeartPulse,
    'Medical kit': BriefcaseMedical,
    'Medical cross': Cross,
    Hospital,
    Ambulance,
  },
  Danger: {
    Warning: TriangleAlert,
    Danger: OctagonAlert,
    Skull,
    Biohazard,
    Radiation,
    Flame,
    Zap,
    Explosive: Bomb,
    'Chemical flask': FlaskConical,
    Stop: Hand,
    'Fire extinguisher': FireExtinguisher,
    'Safety alert': ShieldAlert,
  },
  Everyday: {
    Coffee,
    Leaf,
    Sprout,
    Heart,
    Star,
    Sun,
    Snowflake,
    Apple,
    Cherry,
    Fish,
    Milk,
    Scissors,
    Package,
    Plug,
    Wrench,
    Lightbulb,
    Book,
    House,
    Key,
    Shirt,
    Cat,
    PawPrint,
    Tag,
    Box,
  },
};
// Keep the flat identifiers used by both renderers and saved documents.
export const icons = { ...iconGroups.Medicine, ...iconGroups.Danger, ...iconGroups.Everyday };
export function iconSvg(name) {
  const div = document.createElement('div');
  render(h(icons[name], { size: 96, color: 'black', 'stroke-width': 1.7 }), div);
  return div.innerHTML;
}
export const templates = [
  ['Coffee roast', 'Coffee', 'House Blend', 'MEDIUM ROAST  /  250 G', 1],
  ['Herb garden', 'Sprout', 'Sweet Basil', 'SOWN  ·  12 APR', 2],
  ['Workshop', 'Zap', 'USB-C', 'CABLES  /  01', 3],
  ['Pantry', 'Cherry', 'Cherry Jam', 'HOMEMADE  ·  2026', 4],
  ['Personal', 'Heart', 'Made with love', 'THANK YOU!', 0],
  ['Numbered boxes', 'Package', 'BOX {{id}}', 'INVENTORY', 3],
];
// Append only: the array index is the persisted border ID.
export const borders = [
  'None',
  'Rounded',
  'Double',
  'Square',
  'Dashed',
  'Capsule',
  'Memo',
  'Focus',
  'Clasp',
  'Ticket',
  'Deco',
  'Botanical',
];
export function make(i, portrait) {
  const [, icon, title, sub, border] = templates[i];
  const x = portrait ? 120 : 174;
  return {
    border,
    items: [
      { icon, x: portrait ? 120 : 47, y: portrait ? 90 : 48, size: portrait ? 84 : 48, angle: 0 },
      {
        text: title,
        x,
        y: portrait ? 180 : 39,
        size: i === 4 ? 20 : 26,
        bold: true,
        angle: 0,
        font: i === 1 || i === 3 ? 'Georgia' : 'Arial',
      },
      {
        text: sub,
        x,
        y: portrait ? 214 : 65,
        size: portrait ? 13 : 11,
        bold: true,
        font: 'Arial',
        angle: 0,
      },
    ],
  };
}
export const measure = document.createElement('canvas').getContext('2d');
export function width(o) {
  if (o.icon || o.src || o.shape) return o.size;
  measure.font = `${o.bold ? 'bold' : ''} ${o.size}px ${o.font}`;
  return Math.max(6, measure.measureText(o.text).width);
}
export function height(o) {
  return o.size / (o.aspect || 1);
}
export const shapes = { rect: 1.6, line: 22, circle: 1 };
