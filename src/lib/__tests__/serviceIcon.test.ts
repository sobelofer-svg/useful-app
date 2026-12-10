import { serviceIconName } from '../serviceIcon';

describe('serviceIconName', () => {
  it.each([
    ['Speech therapy', 'chatbubbles-outline'],
    ['Language support', 'chatbubbles-outline'],
    ['Occupational therapy', 'hand-left-outline'],
    ['OT', 'hand-left-outline'],
    ['Physical therapy', 'walk-outline'],
    ['PT (group)', 'walk-outline'],
    ['School counseling', 'heart-outline'],
    ['Social skills', 'heart-outline'],
    ['Specialized reading instruction', 'book-outline'],
    ['Math', 'book-outline'],
    ['Behavior support', 'happy-outline'],
    ['Transportation', 'school-outline'],
    ['Potter group', 'school-outline'],
  ])('maps %s to %s', (name, icon) => {
    expect(serviceIconName(name)).toBe(icon);
  });
});
