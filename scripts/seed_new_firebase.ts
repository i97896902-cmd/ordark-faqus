import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc } from 'firebase/firestore';
import { INITIAL_STORES, INITIAL_OFFERS } from '../src/data/initialData';

const cfg = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || '',
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || 'ordark-e6c1c.firebaseapp.com',
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || 'ordark-e6c1c',
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET || 'ordark-e6c1c.firebasestorage.app',
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.VITE_FIREBASE_APP_ID || '',
  firestoreDatabaseId: process.env.VITE_FIREBASE_DATABASE_ID || '(default)',
};

const app = initializeApp(cfg);
const db = getFirestore(app, cfg.firestoreDatabaseId);

const DONER_ALI_PRODUCTS = [
  {
    id: 'prod-doner-beef-sandwich',
    storeId: 'store-doner-ali',
    name: 'ساندوتش دونر لحم بلدي عالفحم',
    description: 'شرائح لحم بقري بلدي 100% متبلة بالخلطة التركية الخاصة مع صوص الثومية والبقدونس في عيش تركي طازج',
    price: 65,
    originalPrice: 75,
    category: 'ساندوتشات دونر',
    image: '/stores/doner-beef.jpg',
    inStock: true,
    popular: true,
    ratingScore: 4.9,
    ratingCount: 142,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'prod-doner-chicken-sandwich',
    storeId: 'store-doner-ali',
    name: 'ساندوتش دونر فراخ أصلية',
    description: 'شاورما دجاج متبلة على السيخ مع صوص المايونيز التركي والمخلل والخيار في خبز تركي سمسم',
    price: 55,
    originalPrice: 65,
    category: 'ساندوتشات دونر',
    image: '/stores/doner-chicken.jpg',
    inStock: true,
    popular: true,
    ratingScore: 4.8,
    ratingCount: 198,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'prod-doner-box-duo',
    storeId: 'store-doner-ali',
    name: 'وجبة دونر بوكس ميكس (لحم + فراخ)',
    description: 'بوكس كرم يضم ساندوتش لحم + ساندوتش فراخ كبير + بطاطس مقرمشة + صوصات دونر علي الخاصة',
    price: 135,
    originalPrice: 155,
    category: 'بوكسات ووجبات عائلية',
    image: '/stores/doner-box.jpg',
    inStock: true,
    popular: true,
    ratingScore: 5.0,
    ratingCount: 220,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'prod-doner-tandoori',
    storeId: 'store-doner-ali',
    name: 'ساندوتش دونر تندوري حار 🔥',
    description: 'فراخ دونر بخلطة التندوري الهندية الحارة مع هالبينو وصوص الجبنة الشيدر الذائبة',
    price: 60,
    category: 'ساندوتشات دونر',
    image: '/stores/doner-chicken.jpg',
    inStock: true,
    popular: true,
    ratingScore: 4.9,
    ratingCount: 95,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'prod-fries-cheese',
    storeId: 'store-doner-ali',
    name: 'بطاطس مقلية بالجبنة الشيدر',
    description: 'بطاطس فارم فريتس مقرمشة مغطاة بصوص الجبنة الشيدر وصوص الرانش',
    price: 35,
    category: 'المقبلات والإضافات',
    image: '/stores/doner-box.jpg',
    inStock: true,
    popular: false,
    ratingScore: 4.7,
    ratingCount: 88,
    createdAt: new Date().toISOString(),
  }
];

const PLATFORM_SETTINGS = {
  id: 'platform-wallets',
  vodafoneCash: '01034034220',
  orangeCash: '01200000000',
  etisalatCash: '01100000000',
  instapayUsername: 'orderak.faqous@instapay',
  updatedAt: new Date().toISOString(),
};

async function seed() {
  console.log('Seeding new Firestore database:', cfg.firestoreDatabaseId);

  // 1. Seed Stores
  for (const s of INITIAL_STORES) {
    await setDoc(doc(db, 'stores', s.id), s);
    console.log(`Stored store: ${s.name}`);
  }

  // 2. Seed Products
  for (const p of DONER_ALI_PRODUCTS) {
    await setDoc(doc(db, 'products', p.id), p);
    console.log(`Stored product: ${p.name}`);
  }

  // 3. Seed Offers
  for (const o of INITIAL_OFFERS) {
    await setDoc(doc(db, 'offers', o.id), o);
    console.log(`Stored offer: ${o.title}`);
  }

  // 4. Seed Platform Settings
  await setDoc(doc(db, 'settings', 'wallets'), PLATFORM_SETTINGS);
  console.log('Stored platform wallet settings');

  console.log('Firebase seeding complete!');
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
