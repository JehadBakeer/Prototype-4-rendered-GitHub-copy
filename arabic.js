/* Arabic (2026-12-03, owner: "translate the whole site to arabic use an appropriate font ... and have the option to switch between them").
   The site's code and data stay in English; this file translates what the visitor sees, as it appears on the page: every text, every
   title and aria-label, and the words drawn on canvases. Switching back to English puts the original words back. The choice is kept
   in the browser (localStorage) and can be forced with ?lang=ar or ?lang=en. Arabic pages read right to left (dir="rtl") and use
   IBM Plex Sans Arabic for text and Noto Kufi Arabic for titles (index.html, the ARABIC block of the styles).
   To add or change a translation: add the English exactly as the page shows it, on the left, in AR_WORDS. */
(() => {
  const AR_WORDS = {
    /* The page and its buttons */
    'Wareef A28': 'وريف A28',
    'Wareef': 'وريف',
    'Loading the model': 'جارٍ تحميل النموذج',
    'The 3D view could not start. Turn on hardware acceleration in your browser, then reload this page.': 'تعذّر تشغيل العرض ثلاثي الأبعاد. فعّل تسريع الأجهزة في متصفحك ثم أعد تحميل الصفحة.',
    'The model could not load. Check your connection, then reload this page.': 'تعذّر تحميل النموذج. تحقّق من اتصالك ثم أعد تحميل الصفحة.',
    '3D model of Wareef A28, a contemporary courtyard villa with a roof annex': 'نموذج ثلاثي الأبعاد لفيلا وريف A28، فيلا معاصرة بفناء داخلي وملحق علوي',
    'Back to the building': 'العودة إلى المبنى',
    'Main': 'القائمة الرئيسية',
    'Orbit': 'جولة حول المنزل',
    'Floors': 'الطوابق',
    'Rooms': 'الغرف',
    'Questions': 'الأسئلة',
    'Walkthrough': 'جولة داخلية',
    'Add your model': 'أضف نموذجك',
    'Book a visit': 'احجز زيارة',
    'Floor': 'الأرضية',
    'Floor plans': 'المخططات',
    'Choose a floor': 'اختر الطابق',
    'Start walkthrough': 'ابدأ الجولة',
    'Back to the view of the whole house': 'العودة إلى عرض المنزل بالكامل',
    'Whole house view': 'عرض المنزل بالكامل',
    'Click to close': 'انقر للإغلاق',
    'Go inside': 'ادخل',
    'See pictures': 'شاهد الصور',
    'Click the card to close it': 'انقر على البطاقة لإغلاقها',
    'Click anywhere to close': 'انقر في أي مكان للإغلاق',
    'Tap anywhere to close': 'المس أي مكان للإغلاق',
    'Tap a floor to step inside': 'المس طابقًا للدخول',
    'Tap a floor to light it, tap again to go in': 'المس طابقًا لإبرازه، ثم المسه مرة أخرى للدخول',
    'Drag to turn the house': 'اسحب لتدوير المنزل',
    'Tap a room for details. Double-tap to go in.': 'المس غرفة لعرض تفاصيلها، والمسها مرتين للدخول.',
    'Back': 'رجوع',
    'Point at a floor, then click or scroll up to step inside': 'أشر إلى طابق ثم انقر أو مرّر للأعلى للدخول',
    'Simplified computer model of the design. Furniture, fittings and decor are staged. Planting and the neighbourhood are illustrative.': 'نموذج حاسوبي مبسّط للتصميم. الأثاث والتجهيزات والديكور للعرض فقط، والنباتات والحي توضيحية.',
    'Time of day': 'وقت اليوم',
    'Show or hide the time of day controls': 'إظهار أو إخفاء أدوات وقت اليوم',
    'Play the day': 'شغّل اليوم',
    'Room info': 'معلومات الغرفة',
    'Menu': 'القائمة',
    'End of the walkthrough': 'نهاية الجولة',
    'Close': 'إغلاق',
    'Sound off': 'إيقاف الصوت',
    'Sound on': 'تشغيل الصوت',
    'Walk through again': 'أعد الجولة',
    'See the floor plans': 'شاهد المخططات',
    'Pause': 'إيقاف مؤقت',
    'Play': 'تشغيل',
    'Replay': 'إعادة',
    'Previous room': 'الغرفة السابقة',
    'Next room': 'الغرفة التالية',
    'Walk on my own': 'أتجوّل بنفسي',
    'Skip': 'تخطَّ',
    'W A S D to fly. Shift for speed. Drag to look. Click the floor to fly there. Scroll down to leave the room.': 'استخدم W A S D للتنقل، وShift للسرعة. اسحب للنظر حولك. انقر على الأرض للانتقال إليها. مرّر للأسفل لمغادرة الغرفة.',
    'Floor details': 'تفاصيل الطابق',
    'Click a room for details. Double-click to go in.': 'انقر على غرفة لعرض تفاصيلها، وانقر مرتين للدخول.',
    'Tap a room for details. Double-tap to go in.': 'المس غرفة لعرض تفاصيلها، والمس مرتين للدخول.',
    'Tap the floor to fly there. Drag to look around.': 'المس الأرض للانتقال إليها، واسحب للنظر حولك.',
    'Drag to look around': 'اسحب للنظر حولك',
    'Back to building': 'العودة إلى المبنى',
    'Walk through the whole home': 'تجوّل في المنزل كله',
    'Walk through this floor': 'تجوّل في هذا الطابق',
    'Request floor plan': 'اطلب المخطط',
    'Back to floor plan': 'العودة إلى المخطط',
    'Guided flight': 'جولة موجّهة',
    'Rooms on this floor': 'غرف هذا الطابق',
    'Room details and photos': 'تفاصيل الغرفة وصورها',
    '← All rooms': '→ كل الغرف',
    'Open this photo full size': 'افتح الصورة بالحجم الكامل',
    'Photos of this room': 'صور هذه الغرفة',
    'Photos and details for every room': 'صور وتفاصيل كل غرفة',
    'Size': 'المساحة',
    'Ceiling': 'السقف',
    'Walls': 'الجدران',
    'Windows': 'النوافذ',
    'Light from': 'الإضاءة من',
    'Sun now': 'الشمس الآن',
    'Peak sun': 'ذروة الشمس',
    'Fly here': 'انتقل إلى هنا',
    'Previous': 'السابق',
    'Next': 'التالي',
    'Buyer questions': 'أسئلة المشترين',
    'What buyers ask about this home': 'ما يسأله المشترون عن هذا المنزل',
    'Ask the office': 'اسأل المكتب',
    'Skip to the door': 'انتقل إلى الباب',
    'Skip to the house': 'انتقل إلى المنزل',
    'Guided tour': 'جولة مع المرشد',
    'Explore on my own': 'استكشف بنفسي',
    'Play guide': 'تشغيل المرشد',
    'Continue': 'متابعة',
    'End guide': 'إنهاء الجولة',
    'We only use your details to arrange this visit.': 'نستخدم بياناتك لترتيب هذه الزيارة فقط.',
    'Name': 'الاسم',
    'Mobile number': 'رقم الجوال',
    'Request my visit': 'اطلب زيارتي',
    'Sending…': 'جارٍ الإرسال…',
    'We have your request. The office will call you to confirm your visit.': 'استلمنا طلبك، وسيتصل بك المكتب لتأكيد زيارتك.',
    'Your request was not sent. Copy your details and send them to the office.': 'لم يُرسل طلبك. انسخ بياناتك وأرسلها إلى المكتب.',
    'Copy my details': 'انسخ بياناتي',
    'Copied': 'تم النسخ',
    'Room photo': 'صورة الغرفة',
    'Put it on': 'ضعه',
    'Status': 'الحالة',
    'Available': 'متاح',
    'Reserved': 'محجوز',
    'Leased': 'مؤجَّر',
    'Sold': 'مُباع',
    'Price': 'السعر',
    'Beds': 'غرف النوم',
    'Baths': 'دورات المياه',
    'Details': 'التفاصيل',
    'Description': 'الوصف',
    'Not confirmed': 'غير مؤكد',
    'Not confirmed yet. Ask the office.': 'لم يتأكد بعد. اسأل المكتب.',
    'On request': 'عند الطلب',
    'Leave the tour': 'مغادرة الجولة',
    '← Back': '→ رجوع',
    'See this view': 'شاهد هذا المنظر',
    'Room photos not taken': 'لم تُلتقط صور لهذه الغرفة',
    'Room picture not taken': 'لم تُلتقط صورة لهذه الغرفة',
    'Coming soon.': 'قريباً.',
    'Open to the sky': 'مكشوف للسماء',
    'Sun is down': 'غابت الشمس',
    'No direct sun right now': 'لا شمس مباشرة الآن',
    'No direct sun on the floor today': 'لا شمس مباشرة على الأرضية اليوم',
    'The sun is below the horizon': 'الشمس تحت الأفق',
    'Night': 'ليل', 'Twilight': 'شفق', 'Sunrise': 'الشروق', 'Sunset': 'الغروب', 'Golden hour': 'الساعة الذهبية',
    'Morning': 'صباحاً', 'Midday': 'الظهيرة', 'Afternoon': 'العصر',

    /* Floors */
    'Ground Floor': 'الطابق الأرضي', 'First Floor': 'الطابق الأول', 'Roof Annex': 'الملحق العلوي',
    'Ground': 'الأرضي', 'First': 'الأول',

    /* Rooms and places */
    'Outside': 'الخارج',
    'Entry': 'المدخل', 'Entry hall': 'بهو المدخل', 'Back entrance': 'المدخل الخلفي',
    'Majlis': 'المجلس', 'Dining': 'غرفة الطعام', 'Dining room': 'غرفة الطعام', 'Courtyard': 'الفناء',
    'Family Living': 'صالة العائلة', 'Kitchen': 'المطبخ', 'Rear Garden': 'الحديقة الخلفية', 'Stair Hall': 'بهو الدرج',
    'Family Hall': 'بهو العائلة', 'Guest Washbasins': 'مغاسل الضيوف', 'Guest WC': 'دورة مياه الضيوف', 'Family WC': 'دورة مياه العائلة',
    'Service Room': 'غرفة الخدمة', 'Service Bath': 'حمام غرفة الخدمة', 'Guard Room': 'غرفة الحارس', 'Guard Bath': 'حمام الحارس',
    'Side Path': 'الممر الجانبي', 'Parking Court': 'الفناء الأمامي والمواقف',
    'Primary Suite': 'الجناح الرئيسي', 'Bedroom 02': 'غرفة النوم 02', 'Bedroom 03': 'غرفة النوم 03', 'Bedroom 04': 'غرفة النوم 04',
    'Upper Hall': 'البهو العلوي', 'Family Lounge': 'صالة العائلة العلوية', 'Dressing Room': 'غرفة الملابس', 'Primary Bath': 'حمام الجناح الرئيسي',
    'Shared Bath': 'الحمام المشترك', 'Bedroom 04 Bath': 'حمام غرفة النوم 04', 'Rear Terrace': 'التراس الخلفي',
    'Roof Majlis': 'مجلس السطح', 'Front Terrace': 'التراس الأمامي', 'Side Terrace': 'التراس الجانبي', 'Roof Bath': 'حمام السطح',
    'Laundry': 'غرفة الغسيل', 'Service Terrace': 'تراس الخدمة',
    'Street gate': 'البوابة الخارجية', 'Front court': 'الفناء الأمامي',

    /* Finishes */
    'Oak boards': 'ألواح خشب البلوط',
    'Pearl porcelain, 60 x 120 cm': 'بورسلين لؤلؤي، 60 × 120 سم',
    'Matt porcelain, 60 x 60 cm': 'بورسلين مطفي، 60 × 60 سم',
    'Warm white plaster': 'لياسة بيضاء دافئة',
    'Light-cut limestone': 'حجر جيري فاتح',
    'Limestone paving': 'أرضية من الحجر الجيري',

    /* The home and its floors */
    'Four bedrooms over two floors and a roof annex with its own majlis, around a central courtyard, on a 10 by 30 metre plot.': 'أربع غرف نوم على طابقين وملحق علوي بمجلس خاص، حول فناء مركزي، على أرض مساحتها 10 × 30 متراً.',
    'Guests come in from the street to the majlis and the dining room. The family living room, kitchen and the rear garden sit behind the central courtyard, around the stair.': 'يدخل الضيوف من الشارع إلى المجلس وغرفة الطعام، بينما تقع صالة العائلة والمطبخ والحديقة الخلفية خلف الفناء المركزي حول الدرج.',
    'The primary suite on the street front, three more bedrooms at the back, and an upper family lounge around the stair.': 'الجناح الرئيسي على واجهة الشارع، وثلاث غرف نوم أخرى في الخلف، وصالة عائلية علوية حول الدرج.',
    'A roof majlis with its bathroom and the laundry, opening onto a front terrace under a pergola and a side terrace for lounging.': 'مجلس على السطح مع حمامه وغرفة الغسيل، يطل على تراس أمامي تحت برجولة وتراس جانبي للاسترخاء.',

    /* Room notes */
    "The guests' majlis on the street front, with a window onto the central courtyard.": 'مجلس الضيوف على واجهة الشارع، بنافذة تطل على الفناء المركزي.',
    'The guest entrance from the front court, opening onto the majlis and the dining room.': 'مدخل الضيوف من الفناء الأمامي، يفتح على المجلس وغرفة الطعام.',
    'A table for ten beside tall glass onto the central courtyard.': 'طاولة لعشرة أشخاص بجوار زجاج عالٍ يطل على الفناء المركزي.',
    'A table beside tall glass onto the central courtyard.': 'طاولة بجوار زجاج عالٍ يطل على الفناء المركزي.',
    'The family room, with glass onto the courtyard on one side and a window onto the rear garden on the other.': 'غرفة العائلة، بزجاج يطل على الفناء من جهة ونافذة على الحديقة الخلفية من الجهة الأخرى.',
    'A kitchen with an island, at the back of the house beside the rear garden.': 'مطبخ بجزيرة في الجزء الخلفي من المنزل بجوار الحديقة الخلفية.',
    'An open court in the middle of the house, seen through glass from the dining and family rooms.': 'فناء مكشوف في وسط المنزل، يُرى عبر الزجاج من غرفة الطعام وصالة العائلة.',
    'A three-flight stair rises to the first floor and the roof annex.': 'درج من ثلاث قلبات يصعد إلى الطابق الأول والملحق العلوي.',
    'The family entrance from the rear garden, between the living room and the kitchen.': 'مدخل العائلة من الحديقة الخلفية، بين صالة المعيشة والمطبخ.',
    'Washbasins for the majlis, off the entry.': 'مغاسل للمجلس بجوار المدخل.',
    'A washroom for guests, near the entrance.': 'دورة مياه للضيوف قرب المدخل.',
    'A washroom by the family hall.': 'دورة مياه بجوار بهو العائلة.',
    'A bedroom for household help, off the kitchen, with its own bathroom.': 'غرفة نوم للعاملة المنزلية بجوار المطبخ، مع حمام خاص.',
    "The service room's bathroom.": 'حمام غرفة الخدمة.',
    'A guard room at the street gate, with its own door and bathroom.': 'غرفة حارس عند البوابة الخارجية، بباب وحمام خاصين.',
    "The guard room's bathroom.": 'حمام غرفة الحارس.',
    'A walled garden behind the house, with seating, a palm and olive trees.': 'حديقة مسوّرة خلف المنزل، بجلسة ونخلة وأشجار زيتون.',
    'The path along the side of the house, from the front court to the rear garden.': 'الممر على جانب المنزل، من الفناء الأمامي إلى الحديقة الخلفية.',
    'The front court behind the street gates, with parking and the path to the guest entrance.': 'الفناء الأمامي خلف البوابات الخارجية، مع المواقف والممر إلى مدخل الضيوف.',
    'Parking and the path to the guest entrance, behind the street gates.': 'المواقف والممر إلى مدخل الضيوف، خلف البوابات الخارجية.',
    'The pedestrian gate opens onto the front court and the guest entrance.': 'بوابة المشاة تفتح على الفناء الأمامي ومدخل الضيوف.',
    'On the street front, with a dressing room, its own bathroom and a corner balcony.': 'على واجهة الشارع، مع غرفة ملابس وحمام خاص وشرفة ركنية.',
    'Two single beds, with a window onto the central courtyard.': 'سريران مفردان، بنافذة تطل على الفناء المركزي.',
    'A bedroom with a desk, looking over the rear garden.': 'غرفة نوم بمكتب، تطل على الحديقة الخلفية.',
    'At the back of the house, with a desk and its own bathroom.': 'في الجزء الخلفي من المنزل، بمكتب وحمام خاص.',
    'The top of the stair, with the bedrooms opening from it.': 'أعلى الدرج، وتفتح عليه غرف النوم.',
    'An upper family lounge between the bedrooms and the primary suite.': 'صالة عائلية علوية بين غرف النوم والجناح الرئيسي.',
    "The primary suite's dressing room, between the bedroom and the bathroom.": 'غرفة ملابس الجناح الرئيسي، بين غرفة النوم والحمام.',
    'A freestanding bath, a walk-in shower and a double basin.': 'حوض استحمام مستقل، ودش مفتوح، ومغسلة مزدوجة.',
    'A bathroom shared by Bedrooms 02 and 03.': 'حمام مشترك بين غرفتي النوم 02 و03.',
    "Bedroom 04's own bathroom.": 'الحمام الخاص بغرفة النوم 04.',
    'A small terrace over the service room at the back.': 'تراس صغير فوق غرفة الخدمة في الخلف.',
    'A second majlis on the roof, with sliding glass onto the front terrace.': 'مجلس ثانٍ على السطح، بزجاج منزلق يطل على التراس الأمامي.',
    'Outdoor dining and seating under a steel pergola, over the street front.': 'جلسة وطاولة طعام خارجية تحت برجولة فولاذية، فوق واجهة الشارع.',
    'A walled terrace with loungers beside the roof majlis.': 'تراس مسوّر بكراسي استرخاء بجوار مجلس السطح.',
    'A bathroom beside the roof majlis.': 'حمام بجوار مجلس السطح.',
    'The laundry, with a washer and dryer, on the roof.': 'غرفة الغسيل على السطح، بغسالة ومجفف.',
    'A service terrace at the back of the roof.': 'تراس خدمة في الجزء الخلفي من السطح.',

    /* Points of interest at the stops */
    'Arched mirror': 'مرآة مقوّسة',
    'A full-length mirror in an arched bronze frame.': 'مرآة طويلة بإطار برونزي مقوّس.',
    'Seating': 'الجلسة',
    'A Leila sofa by Stone & Beam in olive linen, a low sofa and two round Ryleigh chairs in wine, on a sand wool rug.': 'كنبة Leila من Stone & Beam بكتان زيتوني، وكنبة منخفضة، وكرسيان دائريان من Ryleigh بلون نبيذي، على سجادة صوف رملية.',
    'Coffee table': 'طاولة القهوة',
    'The Giotto-C table by Digital MHC.': 'طاولة Giotto-C من Digital MHC.',
    'Artwork': 'عمل فني',
    '"The weaving and the player", a painting on a panelled wall of ivory fabric and dark walnut.': 'لوحة «الحياكة والعازف» على جدار مكسوّ بقماش عاجي وخشب جوز داكن.',
    '"The weaving and the player", a painting.': 'لوحة «الحياكة والعازف».',
    'Dining table': 'طاولة الطعام',
    'The Vasco dining table, with eight dining chairs in honey leather.': 'طاولة طعام Vasco مع ثمانية كراسٍ من الجلد العسلي.',
    'Pendant': 'الثريا',
    'A cluster of amber glass over the table.': 'مجموعة من الزجاج الكهرماني فوق الطاولة.',
    'An abstract painting in clay and charcoal tones.': 'لوحة تجريدية بدرجات الطين والفحم.',
    'Courtyard glass': 'زجاج الفناء',
    'Glass from floor to ceiling onto the central courtyard.': 'زجاج من الأرض إلى السقف يطل على الفناء المركزي.',
    'Two low two-seat sofas facing each other across a low teak-slat table.': 'كنبتان منخفضتان بمقعدين متقابلتان حول طاولة منخفضة من شرائح الساج.',
    'Olive tree': 'شجرة زيتون',
    'A small multi-stem olive in a sand ceramic planter.': 'شجرة زيتون صغيرة متعددة السيقان في أصيص خزفي رملي.',
    'A corner sofa, a stone and wood coffee table and two round Ryleigh chairs, on a sand wool rug.': 'كنبة زاوية وطاولة قهوة من الحجر والخشب وكرسيان دائريان من Ryleigh، على سجادة صوف رملية.',
    'TV wall': 'جدار التلفاز',
    'A stone TV wall with a lit bookcase and a 65-inch screen.': 'جدار تلفاز حجري بمكتبة مضاءة وشاشة 65 بوصة.',
    '"The cranes", a painting on a panelled wall of ivory fabric and dark walnut.': 'لوحة «الكراكي» على جدار مكسوّ بقماش عاجي وخشب جوز داكن.',
    '"The cranes", a painting.': 'لوحة «الكراكي».',
    'Island': 'الجزيرة',
    'A quartz island with waterfall ends, clad in oak, with two walnut stools.': 'جزيرة من الكوارتز بأطراف منسدلة، مكسوّة بالبلوط، مع كرسيين عاليين من الجوز.',
    'Cooking wall': 'جدار الطبخ',
    'A four-zone induction hob under a stainless chimney hood, a built-in oven with a glass front, an undermount stainless sink and a built-in dishwasher.': 'موقد حثّي بأربع مناطق تحت شفاط من الستانلس، وفرن مدمج بواجهة زجاجية، ومغسلة ستانلس سفلية التركيب، وغسالة صحون مدمجة.',
    'Fridge': 'الثلاجة',
    'A stainless French-door fridge with a water dispenser.': 'ثلاجة ستانلس ببابين فرنسيين وموزّع ماء.',
    'A low two-seat sofa, a teak lounge chair and a low teak-slat table.': 'كنبة منخفضة بمقعدين، وكرسي استرخاء من الساج، وطاولة منخفضة من شرائح الساج.',
    'Palm': 'نخلة',
    'A small feathery ornamental palm.': 'نخلة زينة صغيرة بسعف ريشي.',
    'Stair': 'الدرج',
    'A three-flight stair round an open well, from the ground floor up to the roof annex.': 'درج من ثلاث قلبات حول فتحة مفتوحة، من الطابق الأرضي حتى الملحق العلوي.',
    'A Leila sofa by Stone & Beam in olive linen and two round Ryleigh chairs in wine, round a stone and wood coffee table.': 'كنبة Leila من Stone & Beam بكتان زيتوني وكرسيان دائريان من Ryleigh بلون نبيذي، حول طاولة قهوة من الحجر والخشب.',
    'A 65-inch screen over a low charcoal TV unit.': 'شاشة 65 بوصة فوق وحدة تلفاز منخفضة بلون الفحم.',
    'Bed': 'السرير',
    'A bed with a tall padded headboard, oak bedside tables and globe pendants either side.': 'سرير بلوح رأس مبطّن عالٍ، وطاولتان جانبيتان من البلوط، وإنارة كروية معلّقة على الجانبين.',
    'Reading chair': 'كرسي القراءة',
    'A Harvey Probber chair in wood and cane, beside a small bronze side table.': 'كرسي Harvey Probber من الخشب والخيزران، بجوار طاولة جانبية برونزية صغيرة.',
    'Two upholstered single beds with an oak bedside table between them.': 'سريران مفردان منجّدان بينهما طاولة جانبية من البلوط.',
    'Desk': 'المكتب',
    'A wall desk with a side drawer and an Eames DSW chair.': 'مكتب جداري بدرج جانبي وكرسي Eames DSW.',
    'A wall desk with a side drawer and an Eames DSW chair, by the window.': 'مكتب جداري بدرج جانبي وكرسي Eames DSW، بجوار النافذة.',
    'A bed with a dark upholstered back and a white cover.': 'سرير بظهر منجّد داكن وغطاء أبيض.',
    'Window': 'النافذة',
    'A window over the rear garden, with a sheer curtain on a ceiling track.': 'نافذة تطل على الحديقة الخلفية، بستارة شفافة على مسار في السقف.',
    'A low bed with a striped cover and oak bedside tables.': 'سرير منخفض بغطاء مقلّم وطاولتين جانبيتين من البلوط.',
    'A low sofa and two Harvey Probber chairs in wood and cane, round the PRISM 90 table in glass and bronze.': 'كنبة منخفضة وكرسيان Harvey Probber من الخشب والخيزران، حول طاولة PRISM 90 من الزجاج والبرونز.',
    'Sliding glass': 'الزجاج المنزلق',
    'Floor-to-ceiling sliding glass onto the front terrace.': 'زجاج منزلق من الأرض إلى السقف يطل على التراس الأمامي.',
    'A two-pedestal table for six to eight with six Eames DSW chairs.': 'طاولة بقاعدتين لستة إلى ثمانية أشخاص مع ستة كراسي Eames DSW.',
    'Lounge': 'جلسة الاسترخاء',
    'A low two-seat sofa and two teak lounge chairs round a low teak-slat table.': 'كنبة منخفضة بمقعدين وكرسيا استرخاء من الساج حول طاولة منخفضة من شرائح الساج.',
    'Outdoor counter': 'الكاونتر الخارجي',
    'A quartz-topped counter with a deep sink and drawers.': 'كاونتر بسطح من الكوارتز مع مغسلة عميقة وأدراج.',
    'Loungers': 'كراسي الاسترخاء',
    'Two low terrace daybeds with linen cushions and a low teak-slat table.': 'سريرا استرخاء منخفضان بوسائد من الكتان وطاولة منخفضة من شرائح الساج.',
    'Beside the terrace door: a front-loading washer and dryer under a quartz counter, a deep sink and a rattan laundry basket.': 'بجوار باب التراس: غسالة أمامية التحميل ومجفف تحت كاونتر من الكوارتز، ومغسلة عميقة، وسلة غسيل من الراتان.',

    /* Picture titles */
    'The front court from above': 'الفناء الأمامي من الأعلى',
    'The front of the house, from the east': 'واجهة المنزل من الشرق',
    'The front of the house, from the west': 'واجهة المنزل من الغرب',
    'The entry, toward the guest door': 'المدخل باتجاه باب الضيوف',
    'Guest washbasins and WC door': 'مغاسل الضيوف وباب دورة المياه',
    'Majlis seating, toward the street window': 'جلسة المجلس باتجاه نافذة الشارع',
    'Majlis, toward the entry and dining room': 'المجلس باتجاه المدخل وغرفة الطعام',
    'Majlis, out to the street': 'المجلس، إطلالة على الشارع',
    'Majlis, out to the courtyard': 'المجلس، إطلالة على الفناء',
    'Dining room, from the courtyard': 'غرفة الطعام من الفناء',
    'Dining room, out to the courtyard': 'غرفة الطعام، إطلالة على الفناء',
    'Courtyard seating': 'جلسة الفناء',
    'Side path to the rear garden': 'الممر الجانبي إلى الحديقة الخلفية',
    'Side path to the front court': 'الممر الجانبي إلى الفناء الأمامي',
    'Family living, toward the TV wall': 'صالة العائلة باتجاه جدار التلفاز',
    'Family living, from the courtyard': 'صالة العائلة من الفناء',
    'Family living, out to the courtyard': 'صالة العائلة، إطلالة على الفناء',
    'Family living, out to the rear garden': 'صالة العائلة، إطلالة على الحديقة الخلفية',
    'Kitchen and island': 'المطبخ والجزيرة',
    'Kitchen, toward the door': 'المطبخ باتجاه الباب',
    'Service room and bath': 'غرفة الخدمة وحمامها',
    'Kitchen, out to the rear garden': 'المطبخ، إطلالة على الحديقة الخلفية',
    'Rear garden seating': 'جلسة الحديقة الخلفية',
    'Rear garden, across the lawn': 'الحديقة الخلفية عبر المسطح الأخضر',
    'The stair well': 'فتحة الدرج',
    'Upper hall, from the lounge': 'البهو العلوي من الصالة',
    'Family lounge seating': 'جلسة صالة العائلة العلوية',
    'Family lounge, toward the primary suite': 'صالة العائلة العلوية باتجاه الجناح الرئيسي',
    'Family lounge, out over the courtyard': 'صالة العائلة العلوية، إطلالة على الفناء',
    'Primary bedroom': 'غرفة النوم الرئيسية',
    'Primary bedroom, out over the courtyard': 'غرفة النوم الرئيسية، إطلالة على الفناء',
    'Primary suite, out of the corner glass to the street': 'الجناح الرئيسي، إطلالة من الزجاج الركني على الشارع',
    'Bedroom 02, the two beds': 'غرفة النوم 02، السريران',
    'Bedroom 02, toward the window': 'غرفة النوم 02 باتجاه النافذة',
    'Bedroom 02, out over the courtyard': 'غرفة النوم 02، إطلالة على الفناء',
    'Bedroom 03, toward the desk': 'غرفة النوم 03 باتجاه المكتب',
    'Bedroom 03, out over the rear garden': 'غرفة النوم 03، إطلالة على الحديقة الخلفية',
    'Bedroom 04, toward the desk': 'غرفة النوم 04 باتجاه المكتب',
    'Bedroom 04, out over the rear garden': 'غرفة النوم 04، إطلالة على الحديقة الخلفية',
    'Roof majlis, toward the stair': 'مجلس السطح باتجاه الدرج',
    'Roof majlis, out to the front terrace': 'مجلس السطح، إطلالة على التراس الأمامي',
    'Roof majlis, out to the side terrace': 'مجلس السطح، إطلالة على التراس الجانبي',
    'Service terrace, toward the door': 'تراس الخدمة باتجاه الباب',
    'Laundry, the utility room': 'غرفة الغسيل والخدمات',
    'Front terrace, toward the majlis': 'التراس الأمامي باتجاه المجلس',
    'Front terrace, lounge and pergola': 'التراس الأمامي، الجلسة والبرجولة',
    'Side terrace, along its length': 'التراس الجانبي على امتداده',
    'The rear garden from the roof': 'الحديقة الخلفية من السطح',
    'The rear garden from the terrace': 'الحديقة الخلفية من التراس',

    /* Buyer questions */
    'Layout and family life': 'التصميم والحياة العائلية',
    'How many floors are there?': 'كم عدد الطوابق؟',
    'Two full floors and a roof annex with a majlis, a bathroom and the laundry.': 'طابقان كاملان وملحق علوي فيه مجلس وحمام وغرفة غسيل.',
    'How many bedrooms are there?': 'كم عدد غرف النوم؟',
    'Four on the first floor: the primary suite and bedrooms 02 to 04. There is also a service room and a guard room on the ground floor.': 'أربع في الطابق الأول: الجناح الرئيسي وغرف النوم من 02 إلى 04، إضافة إلى غرفة خدمة وغرفة حارس في الطابق الأرضي.',
    'Is there a lift?': 'هل يوجد مصعد؟',
    'No lift is shown in the model.': 'لا يظهر مصعد في النموذج.',
    'Can guests reach the majlis without passing family rooms?': 'هل يصل الضيوف إلى المجلس دون المرور بغرف العائلة؟',
    'Yes. The guest entrance opens straight onto the majlis at the street front.': 'نعم، مدخل الضيوف يفتح مباشرة على المجلس في واجهة الشارع.',
    'Is there a room for household help with its own bathroom?': 'هل توجد غرفة للعاملة المنزلية بحمام خاص؟',
    'Yes, the service room off the kitchen, on the ground floor.': 'نعم، غرفة الخدمة بجوار المطبخ في الطابق الأرضي.',
    "Is there a guard or driver's room?": 'هل توجد غرفة حارس أو سائق؟',
    'Yes. A guard room at the street gate has its own door and bathroom.': 'نعم، غرفة حارس عند البوابة الخارجية بباب وحمام خاصين.',
    'Where is the laundry?': 'أين غرفة الغسيل؟',
    'In the roof annex.': 'في الملحق العلوي.',
    'Which way is the Qibla in the main rooms?': 'ما اتجاه القبلة في الغرف الرئيسية؟',
    'Can neighbours see the garden, roof or bedrooms?': 'هل يرى الجيران الحديقة أو السطح أو غرف النوم؟',
    'Which walls can be removed or moved?': 'ما الجدران التي يمكن إزالتها أو نقلها؟',
    'How big is the plot?': 'ما مساحة الأرض؟',
    '10 by 30 metres, or 300 m².': '10 × 30 متراً، أي 300 م².',
    'Is there a garden?': 'هل توجد حديقة؟',
    'A walled rear garden, a central courtyard open to the sky, and terraces on the roof.': 'حديقة خلفية مسوّرة، وفناء مركزي مكشوف، وتراسات على السطح.',
    'Is there a pool?': 'هل يوجد مسبح؟',
    'No pool is shown in the model.': 'لا يظهر مسبح في النموذج.',
    'How many cars fit? Is parking covered?': 'كم سيارة يتسع الموقف؟ وهل هو مظلّل؟',
    'The front court behind the vehicle gate takes the car. Ask the office how many cars it takes.': 'يتسع الفناء الأمامي خلف بوابة السيارات للسيارة. اسأل المكتب عن عدد السيارات.',
    'How is the garden watered? Who looks after it?': 'كيف تُروى الحديقة؟ ومن يعتني بها؟',
    'Are railings and parapets safe for children?': 'هل الدرابزين والأسوار آمنة للأطفال؟',
    'Build and condition': 'البناء والحالة',
    'What is the house made of?': 'مما بُني المنزل؟',
    'Light-cut limestone, with a black wraparound fascia and matte black aluminium windows.': 'حجر جيري فاتح، مع إطار أسود محيط ونوافذ ألمنيوم سوداء مطفية.',
    'How old is the home? What year was it finished?': 'كم عمر المنزل؟ وفي أي سنة اكتمل بناؤه؟',
    'Who designed it and who built it?': 'من صمّمه ومن بناه؟',
    'How long is left on the structural warranty?': 'كم تبقّى من ضمان الهيكل الإنشائي؟',
    'Are the walls and roof insulated?': 'هل الجدران والسطح معزولة؟',
    'Are the windows double glazed?': 'هل النوافذ بزجاج مزدوج؟',
    'Services': 'الخدمات',
    'Is AC already installed in every room?': 'هل التكييف مركّب في كل الغرف؟',
    'Is water from the city network, or by tanker?': 'هل المياه من الشبكة العامة أم بالصهاريج؟',
    'How big are the water tanks?': 'ما سعة خزانات المياه؟',
    'Is fibre internet available? From which provider?': 'هل تتوفر الألياف البصرية؟ ومن أي مزوّد؟',
    'Are there solar panels or a backup supply?': 'هل توجد ألواح شمسية أو مصدر كهرباء احتياطي؟',
    'Neighbourhood': 'الحي',
    'Which district is the home in?': 'في أي حي يقع المنزل؟',
    'How far is the nearest mosque on foot?': 'كم يبعد أقرب مسجد سيراً على الأقدام؟',
    'Which schools, hospitals and shops are nearby?': 'ما المدارس والمستشفيات والمحلات القريبة؟',
    'What is across the street?': 'ماذا يقابل المنزل في الشارع؟',
    'A pocket garden with shaded seating, in the model. The neighbourhood is illustrative.': 'حديقة صغيرة بجلسات مظلّلة في النموذج. الحي توضيحي.',
    'Ownership and buying': 'الملكية والشراء',
    'What is the price? Is it negotiable?': 'ما السعر؟ وهل هو قابل للتفاوض؟',
    'The price is on request.': 'السعر عند الطلب.',
    'Is the deed clear of any mortgage or dispute?': 'هل الصك خالٍ من أي رهن أو نزاع؟',
    'Can it be bought with bank finance or Sakani?': 'هل يمكن الشراء بتمويل بنكي أو عبر سكني؟',
    'Can a non-Saudi buy it?': 'هل يمكن لغير السعودي شراؤه؟',
    'How soon can a buyer get the keys?': 'متى يستلم المشتري المفاتيح؟',
    'How can I book a visit?': 'كيف أحجز زيارة؟',
    'Use Book a visit at the top of this page.': 'استخدم زر «احجز زيارة» أعلى هذه الصفحة.',
  };

  /* Words inside longer strings the code builds (numbers and names filled in). Each turns one piece; pieces joined by " · " are turned one by one. */
  const AR_PATTERNS = [
    [/^Floor (\d+)$/, (m) => `الطابق ${m[1]}`],
    [/^About ([\d.]+) × ([\d.]+) m$/, (m) => `حوالي ${m[1]} × ${m[2]} م`],
    [/^([\d.]+) × ([\d.]+) m$/, (m) => `${m[1]} × ${m[2]} م`],
    [/^([\d.]+) m²$/, (m) => `${m[1]} م²`],
    [/^([\d.]+) m$/, (m) => `${m[1]} م`],
    [/^([\d.]+) m ceiling$/, (m) => `سقف بارتفاع ${m[1]} م`],
    [/^(\S+) bed$/, (m) => `${m[1]} غرف نوم`],
    [/^(\S+) bath$/, (m) => `${m[1]} دورات مياه`],
    [/^Photo (\d+) of (\d+)$/, (m) => `الصورة ${m[1]} من ${m[2]}`],
    [/^Show photo (\d+)$/, (m) => `اعرض الصورة ${m[1]}`],
    [/^(.+), photo (\d+)$/, (m) => `${tr(m[1])}، الصورة ${m[2]}`],
    [/^(.+): click for details, double click to go in$/, (m) => `${tr(m[1])}: انقر للتفاصيل، وانقر مرتين للدخول`],
    [/^(.+): click for details, double click for pictures$/, (m) => `${tr(m[1])}: انقر للتفاصيل، وانقر مرتين لعرض الصور`],
    [/^(\d+) of (\d+) answered$/, (m) => `تمت الإجابة عن ${m[1]} من ${m[2]}`],
    [/^(\d+)% of the floor in direct sun$/, (m) => `${m[1]}٪ من الأرضية تحت الشمس المباشرة`],
    [/^Sunrise (.+)$/, (m) => `الشروق ${m[1]}`],
    [/^Sunset (.+)$/, (m) => `الغروب ${m[1]}`],
    [/^([↑↓]) (.+)$/, (m) => `${m[1]} ${tr(m[2])}`],
    [/^← (.+)$/, (m) => `→ ${tr(m[1])}`],
  ];

  const lower = new Map(Object.entries(AR_WORDS).map(([en, ar]) => [en.toLowerCase(), ar]));
  const ARABIC = /[؀-ۿ]/;
  function tr(text) {
    if (!text || ARABIC.test(text)) return text;
    const lead = text.match(/^\s*/)[0];
    const tail = text.match(/\s*$/)[0];
    const core = text.trim();
    if (!core || !/[A-Za-z]/.test(core)) return text;
    let out = AR_WORDS[core] || lower.get(core.toLowerCase());
    if (!out && core.includes(' · ')) {
      const parts = core.split(' · ').map(tr);
      if (parts.some((part, i) => part !== core.split(' · ')[i])) out = parts.join(' · ');
    }
    if (!out) {
      for (const [pattern, make] of AR_PATTERNS) {
        const m = core.match(pattern);
        if (m) { out = make(m); break; }
      }
    }
    return out ? lead + out + tail : text;
  }

  /* Keeping the English: each text and attribute remembers what the code put there, so English can come back. */
  const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  const textWas = new WeakMap();
  const textNow = new WeakMap();
  const attrWas = new WeakMap();
  let on = false;

  const skip = (node) => {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !el || el.closest('script, style, textarea, [data-no-translate]');
  };
  function turnText(node) {
    if (skip(node)) return;
    const data = node.data;
    if (textNow.get(node) === data) return;
    /* A word that means something else in one place (Floor: the flooring in a room card, the storey in the house view) carries its own Arabic in data-ar. */
    const own = node.parentElement.dataset.ar;
    const ar = own && data.trim() && !ARABIC.test(data) ? own : tr(data);
    textWas.set(node, data);
    textNow.set(node, ar);
    if (ar !== data) node.data = ar;
  }
  function turnAttrs(el) {
    if (el.closest('[data-no-translate]')) return;
    let was = attrWas.get(el);
    ATTRS.forEach((name) => {
      const value = el.getAttribute(name);
      if (value === null) return;
      if (was && was[name] && was[name].ar === value) return;
      const ar = tr(value);
      if (!was) { was = {}; attrWas.set(el, was); }
      was[name] = { en: value, ar };
      if (ar !== value) el.setAttribute(name, ar);
    });
  }
  function turnTree(root) {
    if (root.nodeType === 3) { turnText(root); return; }
    if (root.nodeType !== 1) return;
    turnAttrs(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === 3) turnText(node); else turnAttrs(node);
    }
  }
  function backTree(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      if (node.nodeType === 3) {
        if (textNow.has(node) && textNow.get(node) === node.data) node.data = textWas.get(node);
        textNow.delete(node);
      } else if (node.nodeType === 1 && attrWas.has(node)) {
        const was = attrWas.get(node);
        Object.entries(was).forEach(([name, { en, ar }]) => { if (node.getAttribute(name) === ar) node.setAttribute(name, en); });
        attrWas.delete(node);
      }
    }
  }

  const watcher = new MutationObserver((changes) => {
    if (!on) return;
    changes.forEach((change) => {
      if (change.type === 'characterData') turnText(change.target);
      else if (change.type === 'attributes') turnAttrs(change.target);
      else change.addedNodes.forEach(turnTree);
    });
  });

  /* Words drawn on canvases (the plaques in the 3D view). */
  const fill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function fillText(text, ...rest) {
    return fill.call(this, on ? tr(String(text)) : text, ...rest);
  };

  const englishTitle = document.title;
  function setLanguage(lang, keep = true) {
    on = lang === 'ar';
    const root = document.documentElement;
    root.lang = on ? 'ar' : 'en';
    root.dir = on ? 'rtl' : 'ltr';
    document.title = on ? tr(englishTitle) : englishTitle;
    if (on) {
      turnTree(document.body);
      watcher.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    } else {
      watcher.disconnect();
      backTree(document.body);
    }
    const toggle = document.getElementById('lang-toggle');
    if (toggle) {
      toggle.textContent = on ? 'English' : 'العربية';
      toggle.lang = on ? 'en' : 'ar';
      toggle.setAttribute('aria-label', on ? 'Switch to English' : 'التبديل إلى العربية');
    }
    /* Arabic is the default (2026-12-12, owner: "make the default arabic"): every new visit opens in Arabic; a switch to English
       lasts this tab's visit only (sessionStorage), so reloads keep it but the next visit starts in Arabic again. */
    if (keep) try { sessionStorage.setItem('site-lang', root.lang); } catch (error) { /* private window: the choice lasts this page only */ }
  }

  const asked = new URLSearchParams(location.search).get('lang');
  let saved = null;
  try { saved = sessionStorage.getItem('site-lang'); } catch (error) { saved = null; }
  const start = asked === 'ar' || asked === 'en' ? asked : saved || 'ar';
  const toggle = document.getElementById('lang-toggle');
  if (toggle) toggle.addEventListener('click', () => setLanguage(on ? 'en' : 'ar'));
  setLanguage(start, false);
  window.siteLanguage = { set: setLanguage, tr };
})();
