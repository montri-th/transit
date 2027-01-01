/**
 * citymeter-shell · the CityMETER demos, for the dataset picker in the header (js/shell/header.js).
 *
 * Group and address per the dataset registry, R01_DATASETS (`dataset_group`, `demo_web_url`), read 2026-11-18: every demo
 * reads the group it had on 2026-11-12, and the two that joined since have their rows (below).
 * Hospital and School are Living since the owner's decision of 2026-11-12 (registry change
 * CHANGE-LIVING-HEALTH-EDUCATION-20261112-01, `group_basis` owner_2026-11-12_basic_service_access_and_coverage: access to
 * care and to education, and how far basic services reach, read as quality of life); they were Location in the reading
 * of 2026-11-08. The other thirteen groups read the same as on 2026-11-08 and 2026-11-10. University moved with them;
 * its demo (registry research.TH.university, montri-th/university) joined in 0.6.1, 2026-11-12. Commercial District
 * (the central neighbourhood registry against the 16 demos, montri-th/commercialdistrict) joined in 0.6.2, 2026-11-16,
 * in Location by the owner's request of that day; the registry carries it since as research.TH.commercialdistrict, Location (read 2026-11-18). Housing Estate (registry research.TH.housing_estate, group Land;
 * montri-th/housingestate) joined in 0.6.3, 2026-11-18. Tourism (registry research.TH.tourism_supply, group Location by
 * the owner's confirmation of 2026-11-27; montri-th/tourism: attractions, activities and communities) joined in 0.6.6,
 * 2026-11-27. Administrative Area (registry research.TH.local-administrative-organizations, the research sheet
 * “Administrative area”: provinces, อปท. and Bangkok's แขวง; montri-th/administrativearea) joined in 0.6.7, 2026-12-02, in
 * Location by the owner's answer of that day (the registry row had no dataset_group yet). Road
 * (registry research.TH.road, group Living with review status proposed, read 2026-12-04; montri-th/road: public roads by
 * type, reported traffic volumes and who maintains them) joined in 0.6.8, 2026-12-04. Optical Shops (registry
 * research.TH.optical, group Location, read 2026-12-09; montri-th/opticalshops: optical shops across Thailand by brand,
 * venue and the central neighbourhood registry) joined in 0.6.9, 2026-12-09. Tourism became Tourist Destination in
 * 0.6.10, 2026-12-12 (a new address at the owner's request; montri-th/touristdestination, formerly
 * montri-th/tourism; the same registry row and production code `tourism`). Factory's demo address
 * was added to the registry on 2026-11-08. Industrial Estate (registry
 * research.TH.industrial_estates, group Land) lives inside the Factory repository: `pages` is its path on GitHub Pages
 * (montri-th.github.io/factory/industrialestate/), `path` its path on the CityMETER Pages site (0.5.4). `at: true` marks a demo on citymeter-shell: it opens
 * the area of `?at=` (a production path such as BKK/D/1039 or BKK/S/103902; a demo opens the deepest level it
 * carries). The others open their own start page until they move onto the shell (since 0.4.3 every demo is on it).
 * `en: true` marks a demo whose pages declare English (0.5.0: Office; 0.5.1: Hotel, Hospital; 0.5.2: School, Government
 * Office, Factory; 0.5.3: Pharmacy, Restaurants; 0.5.4: Industrial Estate; 0.6.1: University; 0.6.2: Commercial
 * District; 0.6.3: Housing Estate; 0.6.4: Shopping Center; 0.6.6: Tourism; 0.6.7: Administrative Area; 0.6.8: Road;
 * 0.6.9: Optical Shops; 0.6.10: Tourist Destination, renamed from Tourism; 0.6.11: Company; 0.7.5: Population; 0.7.6: Land
 * Expropriation; 0.7.7: the fifteen demos that joined that day; 0.7.8: the seven that joined that day; 0.8.1: Resident; 0.8.2: Road
 * Accessibility): from an English page its link carries lang=en.
 * Population (montri-th/population: registered people by month, age and sex for Thailand, provinces, districts and
 * subdistricts; its registry row research.TH.population-registry-office has no dataset_group yet, read 2026-12-12) joins in
 * 0.7.5, 2026-12-18, in Living as the time-series plan proposes for it (TS-72), with the owner's approval of the release.
 * Land Expropriation (registry research.TH.land_expropriation, group Land, read 2026-12-23; montri-th/landexpropriation:
 * the survey zones of the expropriation decrees, each drafted line checked against the Royal Gazette's own printed map)
 * joins in 0.7.6, 2026-12-23, in Land, at the owner's request.
 * Fifteen demos join in 0.7.7, 2026-12-24, at the owner's request for a demo of every dataset that has a research
 * master, each in the group the dataset registry gives its row (read 2026-12-24) — Location: Apparel
 * (research.TH.apparel; montri-th/apparel), Bank (research.TH.bank; montri-th/bank), Beauty Clinic
 * (research.TH.beauty_clinic; montri-th/beautyclinic), Beauty Stores (research.TH.beauty; montri-th/beautystores),
 * Car Service (research.TH.car_service; montri-th/carservice), Cinema and Theatre (research.TH.cinema_theatre;
 * montri-th/cinematheatre), Furniture and DIY (research.TH.furniture; montri-th/furniture), Gold Shops
 * (research.TH.gold; montri-th/goldshops), Hobby Stores (research.TH.hobby; montri-th/hobbystores), Massage and Spa
 * (research.TH.massage_spa; montri-th/massagespa), Nail Salon (research.TH.nail; montri-th/nail), Pet
 * (research.TH.pet; montri-th/pet), Playground (research.TH.playground; montri-th/playground), Salon and Barber
 * (research.TH.salon_barber; montri-th/salonbarber), Sport Stores (research.TH.sport; montri-th/sportstores). The
 * fifteen read outlets across Thailand by brand, venue and the central neighbourhood registry, in the format of
 * Optical Shops; every one is on the shell (`at`) with English pages.
 * Seven demos join in 0.7.8, 2026-12-25, at the owner's request for a demo of every dataset that has a research
 * master, each in the group the dataset registry gives its row (read 2026-12-24) — Land: Condominium
 * (research.TH.condominium; montri-th/condominium), Shophouse for Rent (research.TH.shophouse_for_rent;
 * montri-th/shophouserent), Shophouse for Sale (research.TH.shophouse_for_sale; montri-th/shophousesale); Location:
 * Market and Food Court (research.TH.market_food_court; montri-th/marketfoodcourt); Living: Arts and Edutainment
 * (research.TH.arts_edutainment; montri-th/artsedutainment), Park (research.TH.park; montri-th/park), Temple
 * (research.TH.temple; montri-th/temple); every one is on the shell (`at`) with English pages.
 * Land for Sale (research.TH.land_for_sale; montri-th/landsale), in Land, joins in 0.14.0, 2027-01-01, at the owner's
 * request: the first of the demos of property on offer.
 * Condo for Sale (research.TH.condo_for_sale; montri-th/condosale) and Condo for Rent (research.TH.condo_for_rent;
 * montri-th/condorent), in Land (registry read 2026-12-30), join in 0.16.0, 2027-01-01, at the owner's request: what
 * listings ask on the condominiums of Condominium, floor by floor. House for Sale (research.TH.house_for_sale;
 * montri-th/housesale), in Land (registry read 2026-12-30), joins with them: what listings ask for a whole house, and
 * which estates of Housing Estate have listings.
 * Resident (montri-th/resident: the registered people of every subdistrict placed in the buildings that should be homes;
 * no row in the dataset registry yet) joins in 0.8.1, 2026-12-25, in Living beside Population, at the owner's request.
 * Road Accessibility (registry research.TH.roadaccessibility, group Living with review status needs_review, read 2026-12-25;
 * montri-th/roadaccessibility: which kinds of road pass a place, how many ways out it has and how much of a circle around it
 * can drive in) joins in 0.8.2, 2026-12-25, in Living beside Road, at the owner's request.
 * Names are the English names the demos show in their header (live 2026-11-08), except Shopping Center, whose header
 * reads ศูนย์การค้า (“Shopping centers” in English since its 0.7.0). Change this list only when the registry or a demo changes, in every
 * repository at once.
 *
 * Part of the shared CityMETER demo shell: edit it in every repository at once (js/shell/manifest.json).
 */

export const DEMO_ORIGIN = 'https://montri-th.github.io';
export const GROUPS = Object.freeze(['Land', 'Location', 'Living']);

export const DEMOS = Object.freeze([
  {path: 'condominium', name: 'Condominium', group: 'Land', at: true, en: true},
  {path: 'condorent', name: 'Condo for Rent', group: 'Land', at: true, en: true},
  {path: 'condosale', name: 'Condo for Sale', group: 'Land', at: true, en: true},
  {path: 'hotel', name: 'Hotel', group: 'Land', at: true, en: true},
  {path: 'housesale', name: 'House for Sale', group: 'Land', at: true, en: true},
  {path: 'housingestate', name: 'Housing Estate', group: 'Land', at: true, en: true},
  {path: 'industrialestate', pages: 'factory/industrialestate', name: 'Industrial Estate', group: 'Land', at: true, en: true},
  {path: 'landexpropriation', name: 'Land Expropriation', group: 'Land', at: true, en: true},
  {path: 'landsale', name: 'Land for Sale', group: 'Land', at: true, en: true},
  {path: 'office', name: 'Office', group: 'Land', at: true, en: true},
  {path: 'shophouserent', name: 'Shophouse for Rent', group: 'Land', at: true, en: true},
  {path: 'shophousesale', name: 'Shophouse for Sale', group: 'Land', at: true, en: true},
  {path: 'shoppingcenter', name: 'Shopping Center', group: 'Land', at: true, en: true},
  {path: 'administrativearea', name: 'Administrative Area', group: 'Location', at: true, en: true},
  {path: 'apparel', name: 'Apparel', group: 'Location', at: true, en: true},
  {path: 'bank', name: 'Bank', group: 'Location', at: true, en: true},
  {path: 'beautyclinic', name: 'Beauty Clinic', group: 'Location', at: true, en: true},
  {path: 'beautystores', name: 'Beauty Stores', group: 'Location', at: true, en: true},
  {path: 'camera', name: 'Camera Shops', group: 'Location', at: true},
  {path: 'carservice', name: 'Car Service', group: 'Location', at: true, en: true},
  {path: 'cinematheatre', name: 'Cinema and Theatre', group: 'Location', at: true, en: true},
  {path: 'commercialdistrict', name: 'Commercial District', group: 'Location', at: true, en: true},
  {path: 'company', name: 'Company', group: 'Location', at: true, en: true},
  {path: 'factory', name: 'Factory', group: 'Location', at: true, en: true},
  {path: 'fitness', name: 'Fitness', group: 'Location', at: true},
  {path: 'furniture', name: 'Furniture and DIY', group: 'Location', at: true, en: true},
  {path: 'goldshops', name: 'Gold Shops', group: 'Location', at: true, en: true},
  {path: 'grocery', name: 'Grocery', group: 'Location', at: true},
  {path: 'hobbystores', name: 'Hobby Stores', group: 'Location', at: true, en: true},
  {path: 'luxurybrands', name: 'Luxury Brands', group: 'Location', at: true},
  {path: 'marketfoodcourt', name: 'Market and Food Court', group: 'Location', at: true, en: true},
  {path: 'massagespa', name: 'Massage and Spa', group: 'Location', at: true, en: true},
  {path: 'nail', name: 'Nail Salon', group: 'Location', at: true, en: true},
  {path: 'nonbank', name: 'Non-bank', group: 'Location', at: true, en: true},
  {path: 'opticalshops', name: 'Optical Shops', group: 'Location', at: true, en: true},
  {path: 'pet', name: 'Pet', group: 'Location', at: true, en: true},
  {path: 'pharmacy', name: 'Pharmacy', group: 'Location', at: true, en: true},
  {path: 'playground', name: 'Playground', group: 'Location', at: true, en: true},
  {path: 'restaurant', name: 'Restaurants', group: 'Location', at: true, en: true},
  {path: 'salonbarber', name: 'Salon and Barber', group: 'Location', at: true, en: true},
  {path: 'sportstores', name: 'Sport Stores', group: 'Location', at: true, en: true},
  {path: 'touristdestination', name: 'Tourist Destination', group: 'Location', at: true, en: true},
  {path: 'artsedutainment', name: 'Arts and Edutainment', group: 'Living', at: true, en: true},
  {path: 'governmentoffice', name: 'Government Office', group: 'Living', at: true, en: true},
  {path: 'hospital', name: 'Hospital', group: 'Living', at: true, en: true},
  {path: 'park', name: 'Park', group: 'Living', at: true, en: true},
  {path: 'population', name: 'Population', group: 'Living', at: true, en: true},
  {path: 'resident', name: 'Resident', group: 'Living', at: true, en: true},
  {path: 'road', name: 'Road', group: 'Living', at: true, en: true},
  {path: 'roadaccessibility', name: 'Road Accessibility', group: 'Living', at: true, en: true},
  {path: 'school', name: 'School', group: 'Living', at: true, en: true},
  {path: 'temple', name: 'Temple', group: 'Living', at: true, en: true},
  {path: 'transit', name: 'Transit', group: 'Living', at: true},
  {path: 'university', name: 'University', group: 'Living', at: true, en: true},
].map(Object.freeze));

/** The path of a demo on this origin: a demo kept inside another repository (`pages`) has its own path on GitHub Pages
 * and its `path` on the CityMETER Pages site (0.5.4). */
export const demoPath = demo => (demo.pages && /\.github\.io$/.test(new URL(DEMO_ORIGIN).hostname) ? demo.pages : demo.path);

/** The demo this page belongs to, by its path (/hotel/…), or null. The longest matching path wins, so a demo kept
 * inside another repository (/factory/industrialestate/ on GitHub Pages) is never taken for its host (0.5.4). */
export const currentDemo = (pathname = '') => DEMOS
  .flatMap(d => [d.path, d.pages].filter(Boolean).map(path => ({d, path})))
  .filter(({path}) => pathname === `/${path}` || pathname.startsWith(`/${path}/`))
  .sort((a, b) => b.path.length - a.path.length)[0]?.d || null;

/** The start page of a demo. */
export const demoUrl = demo => `${DEMO_ORIGIN}/${demoPath(demo)}/`;

/** The demo hub on the showcase, one page per language. The logo keeps going to production; the picker ends with a
 * link here (owner's decision of 2026-11-09; demo-platform-review §7). */
export const hubUrl = (lang = 'th') => `${DEMO_ORIGIN}/CityMETER/${lang === 'en' ? 'en/' : ''}demos/`;
