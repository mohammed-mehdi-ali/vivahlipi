export const templates = [
  { id: 'palace-ivory', name: 'Palace Ivory', category: 'Hindu', tags: ['Hindu', 'Engagement', 'Reception'], style: 'Royal heritage', description: 'An ivory palace framed by antique gold florals.', color: '#b88a52', names: ['Ananya', 'Siddharth'], venue: 'The Palace Courtyard, Udaipur' },
  { id: 'burgundy-silk', name: 'Burgundy Silk', category: 'Nikah', tags: ['Nikah', 'Reception'], style: 'Classic romance', description: 'Rich burgundy and gold with a warm evening glow.', color: '#69243b', names: ['Zoya', 'Ayaan'], venue: 'The Grand Pavilion, Lucknow' },
  { id: 'garden-rose', name: 'Garden Rose', category: 'Engagement', tags: ['Engagement', 'Hindu'], style: 'Soft floral', description: 'A delicate rose palette for a garden celebration.', color: '#ae6570', names: ['Meera', 'Arjun'], venue: 'Rose Garden Estate, Jaipur' },
  { id: 'emerald-mehfil', name: 'Emerald Mehfil', category: 'Nikah', tags: ['Nikah', 'Reception'], style: 'Jewel tones', description: 'Deep emerald tones and intricate palace details.', color: '#38695d', names: ['Sara', 'Kabir'], venue: 'The Heritage Hall, Hyderabad' },
  { id: 'midnight-peacock', name: 'Midnight Peacock', category: 'Reception', tags: ['Reception', 'Engagement'], style: 'Evening elegance', description: 'A midnight palette with shimmering gold details.', color: '#39476b', names: ['Ishita', 'Rohan'], venue: 'The Lake Pavilion, Bhopal' },
  { id: 'sunlit-mandap', name: 'Sunlit Mandap', category: 'Hindu', tags: ['Hindu', 'Engagement'], style: 'Golden warmth', description: 'Sunlit marigold tones inspired by festive celebrations.', color: '#b97839', names: ['Kavya', 'Dev'], venue: 'The Marigold Courtyard, Pune' }
];
const studioTemplates = new Map();
export const findTemplate = id => studioTemplates.get(id) || templates.find(template => template.id === id);
export const templateImage = template => {
  const url = template.image || '/assets/' + template.id + '.svg';
  return globalThis.__VIVAH_PREVIEW_ASSETS__?.[url] || url;
};
export function registerTemplates(items) {
  for (let i = templates.length - 1; i >= 0; i--) {
    if (templates[i].id.startsWith('studio-')) templates.splice(i, 1);
  }
  studioTemplates.clear();
  for (const item of Array.isArray(items) ? items : []) {
    if (item && /^studio-[a-f0-9]{16}$/.test(item.id) && !studioTemplates.has(item.id)) {
      studioTemplates.set(item.id, item);
      if (!item.archived) templates.push(item);
    }
  }
}
