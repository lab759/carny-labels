import { h, render } from 'vue';
import {
  Network,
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
    Network,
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
export { templates, borders, make } from '../../packages/core/catalog';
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
