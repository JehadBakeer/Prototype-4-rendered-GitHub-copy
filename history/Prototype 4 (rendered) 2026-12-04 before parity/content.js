/* Everything a client would change lives here: names, floors, rooms, materials and the tour order.
   Room rect = [west, north, east, south] in metres, with the plot centred (10 by 30 m). "North" here is the rear of the plot and "south" the street. The true compass is handled by sun.bearing.
   Rects and floor areas are measured from the model (models\Wareef-A28-Neighbourhood.skp, 2026-11-17). eye and look = [x, z], where you land when you step into a room.
   Status, price and the buyer answers are not in the model, so they stay unconfirmed until the owner gives them.
   ANSWERS at the end of this file fills the Questions panel. Put each answer in its a: '' and it replaces "Not confirmed yet". */
const OAK = 'Oak boards';
const PORCELAIN = 'Pearl porcelain, 60 x 120 cm';
const MATT_PORCELAIN = 'Matt porcelain, 60 x 60 cm';
const PLASTER = 'Warm white plaster';
const LIMESTONE = 'Light-cut limestone';
const PAVING = 'Limestone paving';

const SITE = {
  name: 'Wareef A28',
  location: 'Wareef',
  /* The sun needs the real place. Until the owner confirms it, these are Bayt Al Bustan's (Al Madinah); bearing turns the plot to the compass. */
  sun: { latitude: 24.47, longitude: 39.61, utcOffset: 3, bearing: 35 },
  span: 16,
  gridHalf: 18,
  arrival: [2.0, 9.8],
  frontHall: [2.0, 7.4],
  /* The old guided walk is switched off (every walkthrough is the money-shot tour); this order is kept for the room guide. */
  tour: ['Entry', 'Majlis', 'Dining', 'Courtyard', 'Family Living', 'Kitchen', 'Rear Garden', 'Stair Hall'],
  summary: 'Four bedrooms over two floors and a roof annex with its own majlis, around a central courtyard, on a 10 by 30 metre plot.',
  floors: [
    {
      number: '01',
      name: 'Ground Floor',
      status: 'Not confirmed',
      price: 'On request',
      beds: '0',
      baths: '4',
      area: '150',
      text: 'Guests come in from the street to the majlis and the dining room. The family living room, kitchen and the rear garden sit behind the central courtyard, around the stair.',
      rooms: [
        { name: 'Majlis', rect: [-3.0, 4.5, 1.0, 8.68], eye: [1.6, 5.1], look: [-2.8, 7.9], floor: PORCELAIN, walls: PLASTER, note: 'The guests\' majlis on the street front, with a window onto the central courtyard.' },
        { name: 'Entry', rect: [1.0, 4.5, 2.8, 8.68], eye: [2.0, 8.0], look: [1.6, 1.5], floor: PORCELAIN, walls: PLASTER, note: 'The guest entrance from the front court, opening onto the majlis and the dining room.' },
        { name: 'Dining', rect: [0.95, -0.4, 4.83, 4.5], eye: [1.35, 4.2], look: [4.3, 0.4], floor: PORCELAIN, walls: PLASTER, note: 'A table for ten beside tall glass onto the central courtyard.' },
        { name: 'Family Living', rect: [-3.0, -5.3, 2.2, -0.4], eye: [0.9, -0.9], look: [-2.8, -5.0], floor: PORCELAIN, walls: PLASTER, note: 'The family room, with glass onto the courtyard on one side and a window onto the rear garden on the other.' },
        { name: 'Kitchen', rect: [0.95, -12.85, 4.83, -7.15], eye: [1.45, -7.55], look: [4.5, -11.6], floor: PORCELAIN, walls: PLASTER, note: 'A kitchen with an island, at the back of the house beside the rear garden.' },
      ],
      spaces: [
        { name: 'Courtyard', rect: [-3.0, -0.4, 0.85, 4.45], eye: [3.9, 3.0], look: [-2.5, 1.6], floor: PAVING, walls: LIMESTONE, open: true, note: 'An open court in the middle of the house, seen through glass from the dining and family rooms.' },
        { name: 'Stair Hall', rect: [2.2, -5.1, 4.83, -0.4], eye: [1.0, -4.6], look: [4.5, -4.6], noSize: true, floor: PORCELAIN, walls: PLASTER, note: 'A three-flight stair rises to the first floor and the roof annex.' },
        { name: 'Family Hall', rect: [-0.6, -7.1, 2.3, -5.3], eye: [1.0, -6.2], look: [-0.6, -6.2], floor: PORCELAIN, walls: PLASTER, note: 'The family entrance from the rear garden, between the living room and the kitchen.' },
        { name: 'Guest Washbasins', rect: [2.8, 5.6, 4.83, 7.2], eye: [2.6, 6.4], look: [4.5, 6.4], floor: PORCELAIN, walls: PLASTER, note: 'Washbasins for the majlis, off the entry.' },
        { name: 'Guest WC', rect: [2.8, 7.3, 4.83, 8.6], eye: [3.0, 7.6], look: [4.5, 8.3], floor: MATT_PORCELAIN, walls: PLASTER, note: 'A washroom for guests, near the entrance.' },
        { name: 'Family WC', rect: [3.5, -6.9, 4.83, -5.3], eye: [3.6, -6.1], look: [4.6, -6.1], floor: MATT_PORCELAIN, walls: PLASTER, note: 'A washroom by the family hall.' },
        { name: 'Service Room', rect: [0.95, -14.85, 3.6, -12.95], eye: [1.4, -13.2], look: [3.3, -14.5], floor: PORCELAIN, walls: PLASTER, note: 'A bedroom for household help, off the kitchen, with its own bathroom.' },
        { name: 'Service Bath', rect: [3.6, -14.85, 4.83, -12.95], eye: [3.8, -13.9], look: [4.7, -14.5], floor: MATT_PORCELAIN, walls: PLASTER, note: 'The service room\'s bathroom.' },
        { name: 'Guard Room', rect: [2.9, 12.0, 4.75, 14.8], eye: [3.1, 13.9], look: [4.5, 12.4], floor: PORCELAIN, walls: PLASTER, note: 'A guard room at the street gate, with its own door and bathroom.' },
        { name: 'Guard Bath', rect: [3.0, 10.67, 4.75, 11.8], eye: [3.2, 11.6], look: [4.5, 11], floor: MATT_PORCELAIN, walls: PLASTER, note: 'The guard room\'s bathroom.' },
        { name: 'Rear Garden', rect: [-4.8, -14.85, 0.85, -5.3], eye: [-0.2, -7.8], look: [-4.0, -14.0], floor: PAVING, walls: LIMESTONE, open: true, note: 'A walled garden behind the house, with seating, a palm and olive trees.' },
        { name: 'Side Path', rect: [-4.85, -5.3, -3.05, 8.7], eye: [-3.9, 0], look: [-3.9, -5], noSize: true, floor: PAVING, walls: LIMESTONE, open: true, note: 'The path along the side of the house, from the front court to the rear garden.' },
        { name: 'Parking Court', rect: [-4.85, 8.7, 2.8, 15.0], eye: [-1, 12], look: [-4, 9.5], floor: PAVING, walls: LIMESTONE, open: true, note: 'The front court behind the street gates, with parking and the path to the guest entrance.' },
      ],
      people: [],
    },
    {
      number: '02',
      name: 'First Floor',
      status: 'Not confirmed',
      price: 'On request',
      beds: '4',
      baths: '3',
      area: '155',
      text: 'The primary suite on the street front, three more bedrooms at the back, and an upper family lounge around the stair.',
      rooms: [
        { name: 'Primary Suite', rect: [-2.8, 4.7, 1.1, 10.8], eye: [0.48, 6.62], look: [-2.6, 9.1], floor: OAK, walls: PLASTER, note: 'On the street front, with a dressing room, its own bathroom and a corner balcony.' },
        { name: 'Bedroom 02', rect: [-2.76, -5.1, 0.9, -0.4], eye: [0.4, -3.95], look: [-2.6, -0.8], floor: OAK, walls: PLASTER, note: 'Two single beds, with a window onto the central courtyard.' },
        { name: 'Bedroom 03', rect: [-2.76, -9.1, 0.8, -5.3], eye: [0.35, -6.45], look: [-2.5, -9.0], floor: OAK, walls: PLASTER, note: 'A bedroom with a desk, looking over the rear garden.' },
        { name: 'Bedroom 04', rect: [1.0, -12.8, 4.8, -7.2], eye: [1.65, -7.6], look: [4.4, -11.5], floor: OAK, walls: PLASTER, note: 'At the back of the house, with a desk and its own bathroom.' },
      ],
      spaces: [
        { name: 'Upper Hall', rect: [0.9, -7.1, 4.8, 0.0], eye: [1.7, -1.6], look: [2.6, 2.8], floor: OAK, walls: PLASTER, note: 'The top of the stair, with the bedrooms opening from it.' },
        { name: 'Family Lounge', rect: [1.5, 0.0, 4.8, 4.2], eye: [4.3, -0.2], look: [1.0, 3.3], floor: OAK, walls: PLASTER, note: 'An upper family lounge between the bedrooms and the primary suite.' },
        { name: 'Dressing Room', rect: [1.1, 4.3, 4.8, 6.6], eye: [1.6, 4.6], look: [4.5, 6.3], floor: OAK, walls: PLASTER, note: 'The primary suite\'s dressing room, between the bedroom and the bathroom.' },
        { name: 'Primary Bath', rect: [1.1, 6.85, 4.8, 9.2], eye: [2.83, 7.0], look: [2.75, 9.5], floor: MATT_PORCELAIN, walls: PLASTER, note: 'A freestanding bath, a walk-in shower and a double basin.' },
        { name: 'Shared Bath', rect: [2.44, -7.0, 4.8, -5.3], eye: [2.6, -6.1], look: [4.6, -6.1], floor: MATT_PORCELAIN, walls: PLASTER, note: 'A bathroom shared by Bedrooms 02 and 03.' },
        { name: 'Bedroom 04 Bath', rect: [2.44, -8.9, 4.8, -7.2], eye: [2.6, -8.0], look: [4.6, -8.0], floor: MATT_PORCELAIN, walls: PLASTER, note: 'Bedroom 04\'s own bathroom.' },
        { name: 'Rear Terrace', rect: [0.8, -15.0, 5.0, -13.0], eye: [1.2, -13.4], look: [4.6, -14.6], floor: PAVING, walls: LIMESTONE, open: true, note: 'A small terrace over the service room at the back.' },
      ],
    },
    {
      number: '03',
      name: 'Roof Annex',
      status: 'Not confirmed',
      price: 'On request',
      beds: '0',
      baths: '1',
      area: '59',
      text: 'A roof majlis with its bathroom and the laundry, opening onto a front terrace under a pergola and a side terrace for lounging.',
      rooms: [
        { name: 'Roof Majlis', rect: [0.9, -5.3, 4.8, 4.6], eye: [2.03, 0.17], look: [4.6, 2.6], floor: PORCELAIN, walls: PLASTER, note: 'A second majlis on the roof, with sliding glass onto the front terrace.' },
        { name: 'Front Terrace', rect: [-2.9, 4.6, 4.8, 10.8], eye: [3.5, 5.2], look: [-2.5, 10.4], floor: PAVING, walls: LIMESTONE, open: true, note: 'Outdoor dining and seating under a steel pergola, over the street front.' },
        { name: 'Side Terrace', rect: [-2.9, -9.3, 0.8, -0.2], eye: [0.4, -0.6], look: [-2.5, -8.8], floor: PAVING, walls: LIMESTONE, open: true, note: 'A walled terrace with loungers beside the roof majlis.' },
      ],
      spaces: [
        { name: 'Roof Bath', rect: [2.44, -7.0, 4.8, -5.3], eye: [2.6, -6.1], look: [4.6, -6.1], floor: MATT_PORCELAIN, walls: PLASTER, note: 'A bathroom beside the roof majlis.' },
        { name: 'Laundry', rect: [2.44, -9.1, 4.8, -7.2], eye: [2.6, -8.0], look: [4.6, -8.6], floor: MATT_PORCELAIN, walls: PLASTER, note: 'The laundry, with a washer and dryer, on the roof.' },
        { name: 'Service Terrace', rect: [0.8, -13.0, 5.0, -9.3], eye: [1.4, -9.8], look: [4.5, -12.6], floor: PAVING, walls: LIMESTONE, open: true, note: 'A service terrace at the back of the roof.' },
      ],
    },
  ],
};

const ANSWERS = [
  { topic: 'Layout and family life', items: [
    { q: 'How many floors are there?', a: 'Two full floors and a roof annex with a majlis, a bathroom and the laundry.' },
    { q: 'How many bedrooms are there?', a: 'Four on the first floor: the primary suite and bedrooms 02 to 04. There is also a service room and a guard room on the ground floor.' },
    { q: 'Is there a lift?', a: 'No lift is shown in the model.' },
    { q: 'Can guests reach the majlis without passing family rooms?', a: 'Yes. The guest entrance opens straight onto the majlis at the street front.' },
    { q: 'Is there a room for household help with its own bathroom?', a: 'Yes, the service room off the kitchen, on the ground floor.' },
    { q: 'Is there a guard or driver\'s room?', a: 'Yes. A guard room at the street gate has its own door and bathroom.' },
    { q: 'Where is the laundry?', a: 'In the roof annex.' },
    { q: 'Which way is the Qibla in the main rooms?', a: '' },
    { q: 'Can neighbours see the garden, roof or bedrooms?', a: '' },
    { q: 'Which walls can be removed or moved?', a: '' },
  ] },
  { topic: 'Outside', items: [
    { q: 'How big is the plot?', a: '10 by 30 metres, or 300 m².' },
    { q: 'Is there a garden?', a: 'A walled rear garden, a central courtyard open to the sky, and terraces on the roof.' },
    { q: 'Is there a pool?', a: 'No pool is shown in the model.' },
    { q: 'How many cars fit? Is parking covered?', a: 'The front court behind the vehicle gate takes the car. Ask the office how many cars it takes.' },
    { q: 'How is the garden watered? Who looks after it?', a: '' },
    { q: 'Are railings and parapets safe for children?', a: '' },
  ] },
  { topic: 'Build and condition', items: [
    { q: 'What is the house made of?', a: 'Light-cut limestone, with a black wraparound fascia and matte black aluminium windows.' },
    { q: 'How old is the home? What year was it finished?', a: '' },
    { q: 'Who designed it and who built it?', a: '' },
    { q: 'How long is left on the structural warranty?', a: '' },
    { q: 'Are the walls and roof insulated?', a: '' },
    { q: 'Are the windows double glazed?', a: '' },
  ] },
  { topic: 'Services', items: [
    { q: 'Is AC already installed in every room?', a: '' },
    { q: 'Is water from the city network, or by tanker?', a: '' },
    { q: 'How big are the water tanks?', a: '' },
    { q: 'Is fibre internet available? From which provider?', a: '' },
    { q: 'Are there solar panels or a backup supply?', a: '' },
  ] },
  { topic: 'Neighbourhood', items: [
    { q: 'Which district is the home in?', a: '' },
    { q: 'How far is the nearest mosque on foot?', a: '' },
    { q: 'Which schools, hospitals and shops are nearby?', a: '' },
    { q: 'What is across the street?', a: 'A pocket garden with shaded seating, in the model. The neighbourhood is illustrative.' },
  ] },
  { topic: 'Ownership and buying', items: [
    { q: 'What is the price? Is it negotiable?', a: 'The price is on request.' },
    { q: 'Is the deed clear of any mortgage or dispute?', a: '' },
    { q: 'Can it be bought with bank finance or Sakani?', a: '' },
    { q: 'Can a non-Saudi buy it?', a: '' },
    { q: 'How soon can a buyer get the keys?', a: '' },
    { q: 'How can I book a visit?', a: 'Use Book a visit at the top of this page.' },
  ] },
];
