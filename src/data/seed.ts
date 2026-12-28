import type {
  AppNotification,
  AppUser,
  AuditLogEntry,
  BankAccount,
  CompanySettings,
  CreditNote,
  Customer,
  DebitNote,
  DownloadItem,
  ERPState,
  ExpenseVoucher,
  GoodsReceiptNote,
  GSTRate,
  ImportFeedItem,
  LineItemBase,
  ModuleKey,
  PriceList,
  Product,
  ProductBatch,
  ProductCategory,
  ProductGroup,
  ProductSubgroup,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  Quotation,
  ReceiptEntry,
  RoleDefinition,
  RoleModulePermission,
  SalesInvoice,
  SalesOrder,
  SalesReturn,
  StockAdjustment,
  StockLedgerEntry,
  StockTransfer,
  Supplier,
  SupplierPaymentEntry,
  SurgicalGuideOrder,
  SurgicalGuideProduct,
  UnitOfMeasurement,
  Warehouse,
} from '@/types/erp'
import { addDaysISO, toISODate } from '@/lib/formatters'
import { calculateDocumentTotals, calculateGST, calculateLineItem, round2 } from '@/lib/erp-engine'

const BASE_TODAY = toISODate(new Date())

export const INITIAL_COMPANY_SETTINGS: CompanySettings = {
  companyName: 'FREDNA DENTAL SYSTEMS PVT. LTD.',
  tagline: 'Dental Business Management ERP',
  branchName: 'Mumbai HQ (Andheri East)',
  gstin: '27AAFCF0000A1Z5 (DEMO PLACEHOLDER)',
  pan: 'AAFCF0000A (DEMO)',
  drugLicenseNo: 'MH-MZ4-100294-MD (DEMO)',
  address: 'Unit 402, Dental Trade Hub, Marol MIDC, Andheri East',
  city: 'Mumbai',
  state: 'Maharashtra',
  stateCode: '27',
  pincode: '400093',
  phone: '+91 22 4000 8800 (Demo)',
  email: 'sales@frednadental.demo',
  website: 'www.frednadental.demo',
  bankName: 'HDFC Bank Ltd. (Demo Placeholder)',
  bankAccountNo: '50200000123456',
  ifscCode: 'HDFC0000001',
  bankBranch: 'Marol Naka, Andheri East, Mumbai',
  upiId: 'frednadental@hdfcbank.demo',
  invoicePrefix: 'INV-',
  orderPrefix: 'ORD-',
  surgicalGuidePrefix: 'SG-',
  purchasePrefix: 'PUR-',
  creditNotePrefix: 'CN-',
  debitNotePrefix: 'DN-',
  quotePrefix: 'QT-',
  poPrefix: 'PO-',
  receiptPrefix: 'RCP-',
  defaultTerms:
    '1. Goods once sold & sterile seal opened will not be taken back.\n2. Subject to Mumbai Jurisdiction.\n3. Interest @18% p.a. will be charged on overdue invoices beyond due date.\n4. Demo Presentation Document — Not a statutory tax invoice.',
  financialYearStart: '2026-04-01',
  financialYearEnd: '2027-03-31',
  activeBranchId: 'BR-MUM',
  defaultGstRate: 12,
  defaultUom: 'PCS',
  allowNegativeStock: false,
  requireApprovalBeforeInvoice: true,
  autoDownloadImportErrors: true,
  auditTrailEnabled: true,
}

export const INITIAL_PRODUCT_GROUPS: ProductGroup[] = [
  { id: 'PG-01', code: 'GRP-IMP', name: 'Dental Implants', description: 'Titanium implant fixtures & surgical systems', status: 'Active' },
  { id: 'PG-02', code: 'GRP-ABT', name: 'Abutments & Prosthetics', description: 'Standard, multi-unit, angled abutments, copings & analogs', status: 'Active' },
  { id: 'PG-03', code: 'GRP-KIT', name: 'Surgical Kits', description: 'Implant surgical kits, convenient kits & surgical guide kits', status: 'Active' },
  { id: 'PG-04', code: 'GRP-GRF', name: 'Bone Grafts', description: 'Freossi bone void fillers & regenerative granules', status: 'Active' },
  { id: 'PG-05', code: 'GRP-ORL', name: 'Oral Care & Gels', description: 'Topical anaesthetic gels, cleaners & Plaqfre solutions', status: 'Active' },
]

export const INITIAL_PRODUCT_SUBGROUPS: ProductSubgroup[] = [
  { id: 'PSG-01', code: 'SUB-FIX', name: 'Implant Fixtures', productGroupId: 'PG-01', description: 'Core dental implant fixtures & SANTA line', status: 'Active' },
  { id: 'PSG-02', code: 'SUB-ABT', name: 'Standard & Milling Abutments', productGroupId: 'PG-02', description: 'Angled, cemented, healing, temporary & Ti-base abutments', status: 'Active' },
  { id: 'PSG-03', code: 'SUB-MLT', name: 'Multi-Unit Prosthetics', productGroupId: 'PG-02', description: 'Multi-unit abutments, screws, caps & cylinders', status: 'Active' },
  { id: 'PSG-04', code: 'SUB-COP', name: 'Impression Copings & Analogs', productGroupId: 'PG-02', description: 'Pickup/transfer copings, lab analogs & guide pins', status: 'Active' },
  { id: 'PSG-05', code: 'SUB-KIT', name: 'Implant & Guide Kits', productGroupId: 'PG-03', description: 'Full surgical, guide & convenient mini kits', status: 'Active' },
  { id: 'PSG-06', code: 'SUB-GRF', name: 'Synthetic Bone Granules', productGroupId: 'PG-04', description: '0.25 Gm & 0.50 Gm Freossi bone void granules', status: 'Active' },
  { id: 'PSG-07', code: 'SUB-ORL', name: 'Gels, Cleaners & Mouthwash', productGroupId: 'PG-05', description: 'Frecaine Gel, Frim Cleaner & Plaqfre range', status: 'Active' },
]

export const INITIAL_WAREHOUSES: Warehouse[] = [
  {
    id: 'WH-MUM',
    code: 'WH-MUM-01',
    name: 'Mumbai Central Hub (Andheri)',
    location: 'Marol MIDC, Andheri East',
    city: 'Mumbai',
    state: 'Maharashtra',
    manager: 'Rajesh Kulkarni',
    isDefault: true,
  },
  {
    id: 'WH-PUN',
    code: 'WH-PUN-02',
    name: 'Pune Regional Depot',
    location: 'Bhosari Industrial Estate',
    city: 'Pune',
    state: 'Maharashtra',
    manager: 'Sneha Deshmukh',
    isDefault: false,
  },
  {
    id: 'WH-NGP',
    code: 'WH-NGP-03',
    name: 'Nagpur Vidarbha Stock Point',
    location: 'Hingna Road MIDC',
    city: 'Nagpur',
    state: 'Maharashtra',
    manager: 'Vikram Joshi',
    isDefault: false,
  },
]

export const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: 'CUST-01',
    code: 'C-1001',
    name: 'SmileCare Dental Studio & Implant Centre',
    type: 'Dental Clinic',
    gstin: '27AABCS1122K1Z3',
    contactPerson: 'Dr. Aarav Mehta',
    phone: '+91 98201 11220',
    email: 'accounts@smilecaredental.demo',
    billingAddress: '104, Emerald Plaza, Bandra West, Mumbai - 400050',
    shippingAddress: '104, Emerald Plaza, Bandra West, Mumbai - 400050',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 500000,
    creditDays: 30,
    openingBalance: 42000,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  },
  {
    id: 'CUST-02',
    code: 'C-1002',
    name: 'Sahyadri Super Speciality Dental Hospital',
    type: 'Hospital',
    gstin: '27AAECS2345L1Z8',
    contactPerson: 'Dr. Kavita Patwardhan',
    phone: '+91 98230 44551',
    email: 'procurement@sahyadridental.demo',
    billingAddress: 'Plot 12, Deccan Gymkhana, Pune - 411004',
    shippingAddress: 'Plot 12, Deccan Gymkhana, Pune - 411004',
    city: 'Pune',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 1200000,
    creditDays: 45,
    openingBalance: 115000,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  },
  {
    id: 'CUST-03',
    code: 'C-1003',
    name: 'Apex Dental Supply & Trading Co.',
    type: 'Distributor',
    gstin: '27AADCA5566M1Z1',
    contactPerson: 'Nikhil Agarwal',
    phone: '+91 98190 77882',
    email: 'orders@apexdentalsupply.demo',
    billingAddress: 'Gate 4, Princess Street, Kalbadevi, Mumbai - 400002',
    shippingAddress: 'Godown 9, Bhiwandi Logistics Park, Thane - 421302',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 1500000,
    creditDays: 45,
    openingBalance: 185000,
    salesperson: 'Ananya Nair',
    status: 'Active',
  },
  {
    id: 'CUST-04',
    code: 'C-1004',
    name: 'Dr. Siddharth Gokhale Orthodontic Clinic',
    type: 'Dentist',
    gstin: '27AGBPG4411N1Z9',
    contactPerson: 'Dr. Siddharth Gokhale',
    phone: '+91 97650 33112',
    email: 'drgokhale@ortho.demo',
    billingAddress: '202, Karve Road Chambers, Kothrud, Pune - 411038',
    shippingAddress: '202, Karve Road Chambers, Kothrud, Pune - 411038',
    city: 'Pune',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 350000,
    creditDays: 30,
    openingBalance: 18500,
    salesperson: 'Ananya Nair',
    status: 'Active',
  },
  {
    id: 'CUST-05',
    code: 'C-1005',
    name: 'Deccan Dental Dealers Pvt. Ltd.',
    type: 'Dealer',
    gstin: '27AABCD7788P1Z4',
    contactPerson: 'Prashant Kulkarni',
    phone: '+91 98220 99001',
    email: 'billing@deccandental.demo',
    billingAddress: '45, Sitabuldi Main Road, Nagpur - 440012',
    shippingAddress: '45, Sitabuldi Main Road, Nagpur - 440012',
    city: 'Nagpur',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 900000,
    creditDays: 30,
    openingBalance: 64000,
    salesperson: 'Karan Malhotra',
    status: 'Active',
  },
  {
    id: 'CUST-06',
    code: 'C-1006',
    name: 'PearlWhite Aligners & Aesthetic Studio',
    type: 'Dental Clinic',
    gstin: '27AABCP8899Q1Z2',
    contactPerson: 'Dr. Rhea Kapoor',
    phone: '+91 99204 55667',
    email: 'rhea@pearlwhite.demo',
    billingAddress: '701, Lokhandwala Complex, Andheri West, Mumbai - 400053',
    shippingAddress: '701, Lokhandwala Complex, Andheri West, Mumbai - 400053',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 600000,
    creditDays: 30,
    openingBalance: 29000,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  },
  {
    id: 'CUST-07',
    code: 'C-1007',
    name: 'Gujarat Dental Care Distributors',
    type: 'Distributor',
    gstin: '24AABCG3344R1Z7',
    contactPerson: 'Harshvardhan Patel',
    phone: '+91 98250 12345',
    email: 'purchase@gujaratdental.demo',
    billingAddress: '305, C.G. Road, Navrangpura, Ahmedabad, Gujarat - 380009',
    shippingAddress: '305, C.G. Road, Navrangpura, Ahmedabad, Gujarat - 380009',
    city: 'Ahmedabad',
    state: 'Gujarat',
    stateCode: '24',
    creditLimit: 1000000,
    creditDays: 45,
    openingBalance: 92000,
    salesperson: 'Karan Malhotra',
    status: 'Active',
  },
  {
    id: 'CUST-08',
    code: 'C-1008',
    name: 'Kokan Oral & Maxillofacial Hospital',
    type: 'Hospital',
    gstin: '27AABCK6677S1Z5',
    contactPerson: 'Dr. Milind Sawant',
    phone: '+91 94220 77665',
    email: 'stores@kokanoral.demo',
    billingAddress: 'Near Civil Hospital Chowk, Thane West - 400601',
    shippingAddress: 'Near Civil Hospital Chowk, Thane West - 400601',
    city: 'Thane',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 800000,
    creditDays: 30,
    openingBalance: 54000,
    salesperson: 'Ananya Nair',
    status: 'Active',
  },
  {
    id: 'CUST-09',
    code: 'C-1009',
    name: 'Nashik Crown & Prostho Lab',
    type: 'Dealer',
    gstin: '27AABCN9911T1Z6',
    contactPerson: 'Sandeep More',
    phone: '+91 98500 22334',
    email: 'lab@nashikcrown.demo',
    billingAddress: '18, College Road, Nashik - 422005',
    shippingAddress: '18, College Road, Nashik - 422005',
    city: 'Nashik',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 450000,
    creditDays: 30,
    openingBalance: 12000,
    salesperson: 'Karan Malhotra',
    status: 'Active',
  },
  {
    id: 'CUST-10',
    code: 'C-1010',
    name: 'Dr. Farah Khan Cosmetic Dentistry',
    type: 'Dentist',
    gstin: '27AFKPK1212U1Z3',
    contactPerson: 'Dr. Farah Khan',
    phone: '+91 98211 65432',
    email: 'clinic@farahdental.demo',
    billingAddress: '12, Koregaon Park Lane 5, Pune - 411001',
    shippingAddress: '12, Koregaon Park Lane 5, Pune - 411001',
    city: 'Pune',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 300000,
    creditDays: 15,
    openingBalance: 0,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  },
  {
    id: 'CUST-11',
    code: 'C-1011',
    name: 'Navi Mumbai Dental Mart',
    type: 'Dealer',
    gstin: '27AABCN3434V1Z1',
    contactPerson: 'Vikas Shetty',
    phone: '+91 98207 88990',
    email: 'sales@navimumbaidental.demo',
    billingAddress: 'Shop 22, Sector 17, Vashi, Navi Mumbai - 400703',
    shippingAddress: 'Shop 22, Sector 17, Vashi, Navi Mumbai - 400703',
    city: 'Navi Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 700000,
    creditDays: 30,
    openingBalance: 37500,
    salesperson: 'Ananya Nair',
    status: 'Active',
  },
  {
    id: 'CUST-12',
    code: 'C-1012',
    name: 'Karnataka Implant & Crown Traders',
    type: 'Distributor',
    gstin: '29AABCK5656W1Z8',
    contactPerson: 'Raghavendra Rao',
    phone: '+91 98450 44332',
    email: 'accounts@karnatakaimplant.demo',
    billingAddress: '44, Indiranagar 100ft Road, Bengaluru, Karnataka - 560038',
    shippingAddress: '44, Indiranagar 100ft Road, Bengaluru, Karnataka - 560038',
    city: 'Bengaluru',
    state: 'Karnataka',
    stateCode: '29',
    creditLimit: 1100000,
    creditDays: 45,
    openingBalance: 76000,
    salesperson: 'Karan Malhotra',
    status: 'Active',
  },
  {
    id: 'CUST-13',
    code: 'C-1013',
    name: 'Aurangabad Smile Multispeciality Clinic',
    type: 'Dental Clinic',
    gstin: '27AABCA7878X1Z4',
    contactPerson: 'Dr. Yogesh Chavan',
    phone: '+91 94230 11889',
    email: 'care@aurangabadsmile.demo',
    billingAddress: '8, Jalna Road, Cidco N-3, Chhatrapati Sambhajinagar - 431003',
    shippingAddress: '8, Jalna Road, Cidco N-3, Chhatrapati Sambhajinagar - 431003',
    city: 'Chhatrapati Sambhajinagar',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 400000,
    creditDays: 30,
    openingBalance: 15000,
    salesperson: 'Ananya Nair',
    status: 'Active',
  },
  {
    id: 'CUST-14',
    code: 'C-1014',
    name: 'Kolhapur Dental Care & Lab',
    type: 'Dental Clinic',
    gstin: '27AABCK1357Y1Z2',
    contactPerson: 'Dr. Amruta Patil',
    phone: '+91 98234 56789',
    email: 'amruta@kolhapurdental.demo',
    billingAddress: 'Rajarampuri 4th Lane, Kolhapur - 416008',
    shippingAddress: 'Rajarampuri 4th Lane, Kolhapur - 416008',
    city: 'Kolhapur',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 350000,
    creditDays: 30,
    openingBalance: 9500,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  },
  {
    id: 'CUST-15',
    code: 'C-1015',
    name: 'BrightBite Pediatric & Aligner Centre',
    type: 'Dental Clinic',
    gstin: '27AABCB2468Z1Z9',
    contactPerson: 'Dr. Neha Kulkarni',
    phone: '+91 98205 66778',
    email: 'neha@brightbite.demo',
    billingAddress: '503, Hiranandani Gardens, Powai, Mumbai - 400076',
    shippingAddress: '503, Hiranandani Gardens, Powai, Mumbai - 400076',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 550000,
    creditDays: 30,
    openingBalance: 21000,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  },
  {
    id: 'CUST-16',
    code: 'C-1016',
    name: 'Solapur Dental Depot',
    type: 'Dealer',
    gstin: '27AABCS9753A1Z7',
    contactPerson: 'Mahesh Bhosale',
    phone: '+91 98225 44110',
    email: 'depot@solapurdental.demo',
    billingAddress: 'Navi Peth, Solapur - 413007',
    shippingAddress: 'Navi Peth, Solapur - 413007',
    city: 'Solapur',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 400000,
    creditDays: 30,
    openingBalance: 0,
    salesperson: 'Karan Malhotra',
    status: 'Active',
  },
  {
    id: 'CUST-17',
    code: 'C-1017',
    name: 'Dr. Vikramaditya Rao Endodontics',
    type: 'Dentist',
    gstin: '27ADVPR8642B1Z5',
    contactPerson: 'Dr. Vikramaditya Rao',
    phone: '+91 98690 33221',
    email: 'vikram@raoendo.demo',
    billingAddress: '11, Shivaji Park, Dadar West, Mumbai - 400028',
    shippingAddress: '11, Shivaji Park, Dadar West, Mumbai - 400028',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 250000,
    creditDays: 15,
    openingBalance: 8200,
    salesperson: 'Ananya Nair',
    status: 'Active',
  },
  {
    id: 'CUST-18',
    code: 'C-1018',
    name: 'Goa Coastal Dental Hospital',
    type: 'Hospital',
    gstin: '30AABCG7531C1Z8',
    contactPerson: 'Dr. Cedric Dsouza',
    phone: '+91 98221 90876',
    email: 'stores@goacoastaldental.demo',
    billingAddress: 'MG Road, Panaji, Goa - 403001',
    shippingAddress: 'MG Road, Panaji, Goa - 403001',
    city: 'Panaji',
    state: 'Goa',
    stateCode: '30',
    creditLimit: 650000,
    creditDays: 30,
    openingBalance: 34000,
    salesperson: 'Karan Malhotra',
    status: 'Active',
  },
  {
    id: 'CUST-19',
    code: 'C-1019',
    name: 'Thane Walk-In Dental Supply Counter',
    type: 'Retail Customer',
    gstin: '',
    contactPerson: 'Amit Salunkhe',
    phone: '+91 98199 00112',
    email: 'walkin@thanecounter.demo',
    billingAddress: 'Gokhale Road, Naupada, Thane West - 400602',
    shippingAddress: 'Gokhale Road, Naupada, Thane West - 400602',
    city: 'Thane',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 100000,
    creditDays: 7,
    openingBalance: 0,
    salesperson: 'Ananya Nair',
    status: 'Active',
  },
  {
    id: 'CUST-20',
    code: 'C-1020',
    name: 'Pimpri-Chinchwad Dental Solutions',
    type: 'Dealer',
    gstin: '27AABCP4242D1Z3',
    contactPerson: 'Suresh Jagtap',
    phone: '+91 98233 77119',
    email: 'orders@pcdental.demo',
    billingAddress: 'Sector 27A, Nigdi Pradhikaran, Pune - 411044',
    shippingAddress: 'Sector 27A, Nigdi Pradhikaran, Pune - 411044',
    city: 'Pune',
    state: 'Maharashtra',
    stateCode: '27',
    creditLimit: 550000,
    creditDays: 30,
    openingBalance: 26000,
    salesperson: 'Rohan Deshpande',
    status: 'Active',
  },
]

export const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: 'SUP-01',
    code: 'S-2001',
    name: 'Dentsply Sirona India Pvt. Ltd.',
    gstin: '27AAACD1111A1Z5',
    contactPerson: 'Manish Verma',
    phone: '+91 22 6611 2200',
    email: 'b2b@dentsplyindia.demo',
    address: 'Solitaire Corporate Park, Andheri East, Mumbai - 400093',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 30 Days',
    openingBalance: 140000,
    categoryFocus: 'Implants, Crowns & Consumables',
    status: 'Active',
  },
  {
    id: 'SUP-02',
    code: 'S-2002',
    name: 'Ivoclar Vivadent India Dental Supply',
    gstin: '27AAACI2222B1Z8',
    contactPerson: 'Sonal Jain',
    phone: '+91 22 6789 4400',
    email: 'dispatch@ivoclarindia.demo',
    address: 'Lower Parel Business Tower, Mumbai - 400013',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 30 Days',
    openingBalance: 98000,
    categoryFocus: 'Zirconia & Ceramic Discs/Blocks',
    status: 'Active',
  },
  {
    id: 'SUP-03',
    code: 'S-2003',
    name: '3M India Oral Care Division',
    gstin: '29AAAC3333C1Z2',
    contactPerson: 'Arjun Menon',
    phone: '+91 80 2223 1414',
    email: 'oralcare@3mindia.demo',
    address: 'Concorde Block, UB City, Bengaluru - 560001',
    city: 'Bengaluru',
    state: 'Karnataka',
    stateCode: '29',
    paymentTerms: 'Net 45 Days',
    openingBalance: 165000,
    categoryFocus: 'Dental Caps, Composites & Adhesives',
    status: 'Active',
  },
  {
    id: 'SUP-04',
    code: 'S-2004',
    name: 'Straumann & Medentika MedTech India',
    gstin: '27AAACS4444D1Z1',
    contactPerson: 'Ritu Sharma',
    phone: '+91 22 4099 8811',
    email: 'orders@straumannindia.demo',
    address: 'Bandra Kurla Complex, Mumbai - 400051',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 30 Days',
    openingBalance: 210000,
    categoryFocus: 'Dental Implants & Abutments',
    status: 'Active',
  },
  {
    id: 'SUP-05',
    code: 'S-2005',
    name: 'AlignTech Polymer Sheets & Aligners Ltd.',
    gstin: '27AAACA5555E1Z4',
    contactPerson: 'Kunal Bhatia',
    phone: '+91 20 6622 3300',
    email: 'supply@aligntechsheets.demo',
    address: 'Hinjewadi Phase 2, Pune - 411057',
    city: 'Pune',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 30 Days',
    openingBalance: 75000,
    categoryFocus: 'Teeth Aligners & Thermoforming Foils',
    status: 'Active',
  },
  {
    id: 'SUP-06',
    code: 'S-2006',
    name: 'GC India Dental Pvt. Ltd.',
    gstin: '36AAACG6666F1Z7',
    contactPerson: 'Srinivas Reddy',
    phone: '+91 40 2331 5566',
    email: 'sales@gcindia.demo',
    address: 'Medchal Industrial Park, Hyderabad - 501401',
    city: 'Hyderabad',
    state: 'Telangana',
    stateCode: '36',
    paymentTerms: 'Net 30 Days',
    openingBalance: 52000,
    categoryFocus: 'Glass Ionomer Cements & Consumables',
    status: 'Active',
  },
  {
    id: 'SUP-07',
    code: 'S-2007',
    name: 'Septodont Healthcare India',
    gstin: '27AAACS7777G1Z3',
    contactPerson: 'Deepak Nair',
    phone: '+91 21 9226 1100',
    email: 'pharma@septodontindia.demo',
    address: 'Taloja MIDC, Raigad, Maharashtra - 410208',
    city: 'Navi Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 15 Days',
    openingBalance: 44000,
    categoryFocus: 'Anaesthetics & Endodontic Consumables',
    status: 'Active',
  },
  {
    id: 'SUP-08',
    code: 'S-2008',
    name: 'Shofu & Mani Precision Dental',
    gstin: '27AAACS8888H1Z9',
    contactPerson: 'Pooja Deshmukh',
    phone: '+91 22 2687 9922',
    email: 'orders@shofumani.demo',
    address: 'Goregaon East, Mumbai - 400063',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 30 Days',
    openingBalance: 38000,
    categoryFocus: 'Burs, Files & Polishing Accessories',
    status: 'Active',
  },
  {
    id: 'SUP-09',
    code: 'S-2009',
    name: 'Coltene Whaledent India',
    gstin: '27AAACC9999J1Z6',
    contactPerson: 'Tarun Kapoor',
    phone: '+91 22 2578 3344',
    email: 'trade@colteneindia.demo',
    address: 'Vikhroli West, Mumbai - 400079',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 30 Days',
    openingBalance: 61000,
    categoryFocus: 'Impression Putty & Endodontics',
    status: 'Active',
  },
  {
    id: 'SUP-10',
    code: 'S-2010',
    name: 'Fredna Precision CAD-CAM Mills Pune',
    gstin: '27AAACF1010K1Z2',
    contactPerson: 'Omkar Kulkarni',
    phone: '+91 20 2712 4488',
    email: 'cadcam@frednamills.demo',
    address: 'Chakan MIDC Phase 1, Pune - 410501',
    city: 'Pune',
    state: 'Maharashtra',
    stateCode: '27',
    paymentTerms: 'Net 30 Days',
    openingBalance: 84000,
    categoryFocus: 'Custom Dental Crowns, Caps & Milling Blanks',
    status: 'Active',
  },
]

// 43 FDS Stock products across Fredna Dental Systems categories (Total Stock = 13,257 Units)
type ProductSeedTuple = [
  string, // name
  ProductCategory,
  string, // brand
  string, // hsn
  GSTRate,
  UnitOfMeasurement,
  number, // purchasePrice
  number, // sellingPrice
  number, // mrp
  number, // minStock
  number, // currentStock
  boolean, // batchTracking
  boolean // expiryTracking
]

const PRODUCT_SEEDS: ProductSeedTuple[] = [
  // Dental Implants (2)
  ['Dental Implant Fixture', 'Dental Implants', 'Fredna Implant', '90212900', 5, 'PCS', 2400, 3800, 4500, 200, 3555, true, true],
  ['SANTA', 'Dental Implants', 'Fredna Implant', '90212900', 5, 'PCS', 2200, 3450, 4100, 50, 434, true, true],

  // Abutments & Prosthetics (21)
  ['ABUTMENT SCREW', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 280, 480, 600, 30, 25, true, false],
  ['ANGLED ABUTMENT', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 950, 1550, 1900, 25, 97, true, false],
  ['BIOARK ABUTMENT', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 1100, 1750, 2100, 30, 256, true, false],
  ['CEMENTED ABUTMENT', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 780, 1280, 1550, 25, 126, true, false],
  ['FIXTURE LAB ANALAOG', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90184900', 12, 'PCS', 360, 620, 750, 25, 177, true, false],
  ['GUIDE PIN', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90184900', 12, 'PCS', 320, 540, 680, 20, 54, true, false],
  ['HEALING ABUTMENT', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 520, 880, 1080, 30, 206, true, false],
  ['Milling Abutment', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 890, 1450, 1750, 20, 79, true, false],
  ['MIULTI ABUTMENT CYLINDER SCREW', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 310, 520, 650, 25, 20, true, false],
  ['MULTI ABUTMENT', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 1450, 2250, 2700, 40, 421, true, false],
  ['MULTI ABUTMENT OUTER SCREW', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 290, 490, 600, 20, 12, true, false],
  ['MULTI ANGLED ABUTMENT', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 1650, 2550, 3050, 40, 391, true, false],
  ['MULTI HEALING CAP', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 420, 720, 880, 25, 22, true, false],
  ['MULTI LAB ANALOG', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90184900', 12, 'PCS', 410, 690, 850, 25, 23, true, false],
  ['MULTI PICKUP IMPRESSION COPING', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90184900', 12, 'PCS', 560, 920, 1120, 20, 12, true, false],
  ['MULTI PLASTIC CYLINDER', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 12, 'PCS', 390, 650, 800, 20, 70, true, false],
  ['MULTI TRANSFER IMPRESSION COPING', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90184900', 12, 'PCS', 540, 890, 1080, 20, 66, true, false],
  ['PICKUP IMPRESSION COPING', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90184900', 12, 'PCS', 480, 790, 960, 20, 86, true, false],
  ['TEMPORARY ABUTMENT', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 620, 1020, 1250, 20, 40, true, false],
  ['TI-BASE ABUTMENT', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90212900', 5, 'PCS', 850, 1380, 1680, 25, 97, true, false],
  ['TRANSFER IMPRESSION COPING', 'Abutments & Prosthetics', 'Fredna Prosthetics', '90184900', 12, 'PCS', 450, 750, 920, 20, 77, true, false],

  // Surgical Kits (7)
  ['Convinient Kit', 'Surgical Kits', 'Fredna Surgical', '90184900', 12, 'KIT', 14500, 21500, 25000, 6, 5, true, false],
  ['Convinient Kit -BHM', 'Surgical Kits', 'Fredna Surgical', '90184900', 12, 'KIT', 15200, 22500, 26500, 8, 49, true, false],
  ['Convinient Mini Kit', 'Surgical Kits', 'Fredna Surgical', '90184900', 12, 'KIT', 9200, 13800, 16200, 10, 18, true, false],
  ['Surgical Guide Kit', 'Surgical Kits', 'Fredna Surgical', '90184900', 12, 'KIT', 16800, 24800, 29000, 5, 1, true, false],
  ['Surgical Guide Kit - GSK', 'Surgical Kits', 'Fredna Surgical', '90184900', 12, 'KIT', 17500, 25800, 30000, 6, 25, true, false],
  ['Surgical Kit', 'Surgical Kits', 'Fredna Surgical', '90184900', 12, 'KIT', 19500, 28500, 33000, 6, 5, true, false],
  ['Surgical Kit - BHS', 'Surgical Kits', 'Fredna Surgical', '90184900', 12, 'KIT', 20800, 29800, 34500, 8, 50, true, false],

  // Bone Grafts (5)
  ['FREOSSI GRANULE (BONE VOID FILLER) 0.25 Gm', 'Bone Grafts', 'Freossi Biomaterials', '30064000', 12, 'PCS', 1450, 2250, 2700, 30, 332, true, true],
  ['FREOSSI GRANULES 0.25 Gm (0.25 mm -1.00 mm)', 'Bone Grafts', 'Freossi Biomaterials', '30064000', 12, 'PCS', 1550, 2380, 2850, 25, 46, true, true],
  ['FREOSSI GRANULES 0.25 Gm (1.00 mm -2.00 mm)', 'Bone Grafts', 'Freossi Biomaterials', '30064000', 12, 'PCS', 1550, 2380, 2850, 25, 184, true, true],
  ['FREOSSI GRANULES 0.50 Gm (0.25 mm - 1.00 mm)', 'Bone Grafts', 'Freossi Biomaterials', '30064000', 12, 'PCS', 2450, 3650, 4300, 20, 75, true, true],
  ['FREOSSI GRANULES 0.50 Gm (1.00 mm -2.00 mm)', 'Bone Grafts', 'Freossi Biomaterials', '30064000', 12, 'PCS', 2450, 3650, 4300, 25, 23, true, true],

  // Oral Care & Gels (8)
  ['Frecaine Gel', 'Oral Care & Gels', 'Fredna Care', '30049099', 12, 'TUBE', 190, 320, 390, 30, 187, true, true],
  ['FRIM CLEANER (50ML)', 'Oral Care & Gels', 'Fredna Care', '34029099', 18, 'PCS', 140, 240, 295, 25, 108, true, true],
  ['PLAQFRE (MENTHOL)', 'Oral Care & Gels', 'Plaqfre Oral Care', '33069000', 18, 'PCS', 110, 185, 230, 25, 20, true, true],
  ['PLAQFRE (MENTHOL) 50 ML', 'Oral Care & Gels', 'Plaqfre Oral Care', '33069000', 18, 'PCS', 75, 130, 165, 100, 1923, true, true],
  ['PLAQFRE (ORAL CARE)', 'Oral Care & Gels', 'Plaqfre Oral Care', '33069000', 18, 'PCS', 110, 185, 230, 25, 38, true, true],
  ['PLAQFRE (ORAL CARE) 50 ML', 'Oral Care & Gels', 'Plaqfre Oral Care', '33069000', 18, 'PCS', 75, 130, 165, 100, 1870, true, true],
  ['PLAQFRE (Peppermint)', 'Oral Care & Gels', 'Plaqfre Oral Care', '33069000', 18, 'PCS', 110, 185, 230, 25, 35, true, true],
  ['PLAQFRE (PEPPERMINT) 50 ML', 'Oral Care & Gels', 'Plaqfre Oral Care', '33069000', 18, 'PCS', 75, 130, 165, 100, 1917, true, true],
]

export const INITIAL_PRODUCTS: Product[] = PRODUCT_SEEDS.map((tuple, idx) => {
  const [
    name,
    category,
    brand,
    hsnCode,
    gstRate,
    uom,
    purchasePrice,
    sellingPrice,
    mrp,
    minStockLevel,
    currentStock,
    batchTrackingEnabled,
    expiryTrackingEnabled,
  ] = tuple

  const catPrefix: Record<string, string> = {
    'Dental Implants': 'IMP',
    'Abutments & Prosthetics': 'ABT',
    'Surgical Kits': 'KIT',
    'Bone Grafts': 'GRF',
    'Oral Care & Gels': 'ORL',
  }

  const groupMap: Record<string, string> = {
    'Dental Implants': 'PG-01',
    'Abutments & Prosthetics': 'PG-02',
    'Surgical Kits': 'PG-03',
    'Bone Grafts': 'PG-04',
    'Oral Care & Gels': 'PG-05',
  }

  const getSubgroup = (prodName: string, cat: string): { id: string; name: string } => {
    if (cat === 'Dental Implants') return { id: 'PSG-01', name: 'Implant Fixtures' }
    if (cat === 'Surgical Kits') return { id: 'PSG-05', name: 'Implant & Guide Kits' }
    if (cat === 'Bone Grafts') return { id: 'PSG-06', name: 'Synthetic Bone Granules' }
    if (cat === 'Oral Care & Gels') return { id: 'PSG-07', name: 'Gels, Cleaners & Mouthwash' }
    const upper = prodName.toUpperCase()
    if (upper.includes('COPING') || upper.includes('ANALOG') || upper.includes('ANALAOG') || upper.includes('GUIDE PIN')) {
      return { id: 'PSG-04', name: 'Impression Copings & Analogs' }
    }
    if (upper.includes('MULTI') || upper.includes('MIULTI')) {
      return { id: 'PSG-03', name: 'Multi-Unit Prosthetics' }
    }
    return { id: 'PSG-02', name: 'Standard & Milling Abutments' }
  }

  const sub = getSubgroup(name, category)

  return {
    id: `PROD-${String(idx + 1).padStart(3, '0')}`,
    sku: `FDS-${catPrefix[category] || 'GEN'}-${String(101 + idx)}`,
    name,
    category,
    productGroupId: groupMap[category] || 'PG-01',
    productSubgroupId: sub.id,
    productSubgroup: sub.name,
    brand,
    hsnCode,
    gstRate,
    uom,
    purchasePrice,
    sellingPrice,
    mrp,
    minStockLevel,
    currentStock,
    reservedStock: 0,
    batchTrackingEnabled,
    expiryTrackingEnabled,
    status: 'Active',
    defaultWarehouseId: idx % 5 === 0 ? 'WH-PUN' : 'WH-MUM',
  }
})

// Generate 24 realistic batches (15+ required) with explicit Expired, <30d, <60d, <90d, and Good Stock
export function buildInitialBatches(products: Product[]): ProductBatch[] {
  const batches: ProductBatch[] = []
  const batchProducts = products.filter((p) => p.batchTrackingEnabled)

  const expiryOffsets = [
    -18, // Expired
    -5,  // Expired
    12,  // Expiring in 30 days
    24,  // Expiring in 30 days
    38,  // Expiring in 60 days
    52,  // Expiring in 60 days
    74,  // Expiring in 90 days
    86,  // Expiring in 90 days
    180,
    240,
    365,
    420,
    540,
  ]

  let expOffsetIdx = 0
  batchProducts.forEach((p, idx) => {
    const firstOffset = p.expiryTrackingEnabled
      ? expOffsetIdx < expiryOffsets.length
        ? expiryOffsets[expOffsetIdx++]
        : 180 + (idx % 6) * 60
      : 1400
    const q1 = Math.max(2, Math.ceil(p.currentStock * 0.45))
    const q2 = Math.max(0, p.currentStock - q1)
    const supId = INITIAL_SUPPLIERS[idx % INITIAL_SUPPLIERS.length].id

    batches.push({
      id: `BAT-${String(batches.length + 1).padStart(3, '0')}`,
      batchNumber: `B${26}${String(idx + 10).padStart(3, '0')}A`,
      productId: p.id,
      supplierId: supId,
      warehouseId: p.defaultWarehouseId,
      purchaseDate: addDaysISO(BASE_TODAY, -120 - (idx % 30)),
      mfgDate: addDaysISO(BASE_TODAY, -210 - (idx % 45)),
      expiryDate: p.expiryTrackingEnabled ? addDaysISO(BASE_TODAY, firstOffset) : addDaysISO(BASE_TODAY, 1400),
      qtyReceived: q1 + 10,
      qtyAvailable: q1,
      qtyReserved: p.reservedStock,
      purchaseCost: p.purchasePrice,
      grnNumber: `GRN-26-${101 + idx}`,
    })

    if (q2 > 0) {
      batches.push({
        id: `BAT-${String(batches.length + 1).padStart(3, '0')}`,
        batchNumber: `B${26}${String(idx + 10).padStart(3, '0')}B`,
        productId: p.id,
        supplierId: supId,
        warehouseId: p.defaultWarehouseId,
        purchaseDate: addDaysISO(BASE_TODAY, -35 - (idx % 15)),
        mfgDate: addDaysISO(BASE_TODAY, -90 - (idx % 20)),
        expiryDate: p.expiryTrackingEnabled ? addDaysISO(BASE_TODAY, 320 + (idx % 5) * 45) : addDaysISO(BASE_TODAY, 1600),
        qtyReceived: q2 + 5,
        qtyAvailable: q2,
        qtyReserved: 0,
        purchaseCost: p.purchasePrice,
        grnNumber: `GRN-26-${201 + idx}`,
      })
    }
  })

  return batches
}

export const INITIAL_BANK_ACCOUNTS: BankAccount[] = [
  {
    id: 'BNK-01',
    accountName: 'Fredna Main Operating A/C',
    bankName: 'HDFC Bank Ltd. (Demo Placeholder)',
    accountNumber: '50200000123456',
    ifscCode: 'HDFC0000001',
    branchName: 'Marol Naka, Andheri East, Mumbai',
    accountType: 'Current',
    upiId: 'frednadental@hdfcbank.demo',
    isDefault: true,
    status: 'Active',
  },
  {
    id: 'BNK-02',
    accountName: 'Fredna Surgical & Implant Collection A/C',
    bankName: 'ICICI Bank Ltd.',
    accountNumber: '001805009876',
    ifscCode: 'ICIC0000018',
    branchName: 'Chakala MIDC, Andheri East, Mumbai',
    accountType: 'Collection',
    upiId: 'fdssurgical@icici.demo',
    isDefault: false,
    status: 'Active',
  },
  {
    id: 'BNK-03',
    accountName: 'Fredna Trade Reserve A/C',
    bankName: 'Axis Bank Ltd.',
    accountNumber: '9180200441122',
    ifscCode: 'UTIB0000234',
    branchName: 'BKC Corporate Branch, Mumbai',
    accountType: 'Savings',
    upiId: '',
    isDefault: false,
    status: 'Inactive',
  },
]

export const INITIAL_SURGICAL_GUIDE_PRODUCTS: SurgicalGuideProduct[] = [
  {
    id: 'SGP-01',
    code: 'SGP-001',
    name: 'Single Implant Tooth-Supported Surgical Guide',
    hsnCode: '90211000',
    gstRate: 12,
    defaultAmount: 5500,
    status: 'Active',
    description: 'Single osteotomy CBCT-planned SLA resin guide with titanium sleeve',
  },
  {
    id: 'SGP-02',
    code: 'SGP-002',
    name: 'Dual / Triple Implant Partial-Arch Surgical Guide',
    hsnCode: '90211000',
    gstRate: 12,
    defaultAmount: 8500,
    status: 'Active',
    description: '2–3 implant guided template with mucosal/tooth support',
  },
  {
    id: 'SGP-03',
    code: 'SGP-003',
    name: 'Multiple Implant Quadrant Surgical Guide (4–5 Sites)',
    hsnCode: '90211000',
    gstRate: 12,
    defaultAmount: 11500,
    status: 'Active',
    description: 'Multi-site guided sleeve protocol with drill sequence chart',
  },
  {
    id: 'SGP-04',
    code: 'SGP-004',
    name: 'Full-Arch Bone-Supported All-on-4 / All-on-6 Guide',
    hsnCode: '90211000',
    gstRate: 12,
    defaultAmount: 18500,
    status: 'Active',
    description: 'Stackable bone reduction + fixation pin + osteotomy guide assembly',
  },
  {
    id: 'SGP-05',
    code: 'SGP-005',
    name: 'Zygomatic / Pterygoid Sinus Surgical Guide',
    hsnCode: '90211000',
    gstRate: 12,
    defaultAmount: 22000,
    status: 'Active',
    description: 'Complex anatomical planning with custom lateral window windowing',
  },
  {
    id: 'SGP-06',
    code: 'SGP-006',
    name: 'Digital Wax-Up & Prosthetic Try-In Stent',
    hsnCode: '90212900',
    gstRate: 12,
    defaultAmount: 4500,
    status: 'Active',
    description: 'Pre-surgical radiographic scan stent & occlusal verification shell',
  },
]

export const ERP_MODULES: Array<{
  module: ModuleKey
  label: string
  specialLabel?: string
}> = [
  { module: 'dashboard', label: 'Dashboard' },
  { module: 'orders', label: 'Orders', specialLabel: 'Edit Invoiced Order' },
  { module: 'invoices', label: 'Invoices', specialLabel: 'Cancel Invoice' },
  { module: 'surgicalGuides', label: 'Surgical Guide', specialLabel: 'Edit Invoiced Guide' },
  { module: 'purchases', label: 'Purchases', specialLabel: 'Reverse Purchase' },
  { module: 'creditNotes', label: 'Credit Note', specialLabel: 'Inventory Return Impact' },
  { module: 'debitNotes', label: 'Debit Note', specialLabel: 'Inventory Return Impact' },
  { module: 'products', label: 'Products' },
  { module: 'stockMovement', label: 'Stock Movement', specialLabel: 'Manual Stock Adjust' },
  { module: 'customers', label: 'Customers' },
  { module: 'vendors', label: 'Vendors' },
  { module: 'productGroups', label: 'Product Group' },
  { module: 'productSubgroups', label: 'Product Subgroup' },
  { module: 'surgicalGuideProducts', label: 'Surgical Guide Products' },
  { module: 'reports', label: 'Reports' },
  { module: 'tally', label: 'Tally Reports / Exports' },
  { module: 'userRoles', label: 'User Role', specialLabel: 'Add / Activate User' },
  { module: 'userManagement', label: 'User Management', specialLabel: 'Modify Role Matrix' },
  { module: 'settings', label: 'Settings' },
  { module: 'importFeeds', label: 'Import Feeds' },
  { module: 'downloads', label: 'Downloads' },
]

function buildRolePermissions(
  override: (m: ModuleKey) => Partial<RoleModulePermission>
): RoleModulePermission[] {
  return ERP_MODULES.map((def) => ({
    module: def.module,
    label: def.label,
    specialLabel: def.specialLabel,
    view: false,
    add: false,
    edit: false,
    delete: false,
    approve: false,
    import: false,
    export: false,
    print: false,
    bulkPrint: false,
    generateInvoice: false,
    special: false,
    ...override(def.module),
  }))
}

export const INITIAL_ROLES: RoleDefinition[] = [
  {
    id: 'ROLE-01',
    name: 'Main Admin',
    description: 'Full unrestricted access across all ERP modules, user creation, permission governance, and invoiced order edits.',
    isMainAdmin: true,
    isSystem: true,
    color: 'navy',
    permissions: buildRolePermissions(() => ({
      view: true,
      add: true,
      edit: true,
      delete: true,
      approve: true,
      import: true,
      export: true,
      print: true,
      bulkPrint: true,
      generateInvoice: true,
      special: true,
    })),
  },
  {
    id: 'ROLE-02',
    name: 'Accounts Manager',
    description: 'Manage GST invoices, credit/debit notes, Tally XML/Excel exports, financial reports, and approve orders.',
    isMainAdmin: false,
    isSystem: true,
    color: 'emerald',
    permissions: buildRolePermissions((m) => {
      if (['userRoles', 'userManagement', 'settings'].includes(m)) {
        return { view: m === 'settings' }
      }
      if (['orders', 'surgicalGuides', 'invoices'].includes(m)) {
        return {
          view: true,
          add: true,
          edit: true,
          approve: true,
          export: true,
          print: true,
          bulkPrint: true,
          generateInvoice: true,
          special: m === 'orders' || m === 'surgicalGuides',
        }
      }
      if (['creditNotes', 'debitNotes', 'purchases', 'reports', 'tally', 'downloads', 'importFeeds'].includes(m)) {
        return {
          view: true,
          add: true,
          edit: true,
          import: true,
          export: true,
          print: true,
          bulkPrint: true,
          special: true,
        }
      }
      return { view: true, export: true, print: true }
    }),
  },
  {
    id: 'ROLE-03',
    name: 'Sales Executive',
    description: 'Create and edit Draft orders & Surgical Guide cases, manage customers, and view stock & invoices.',
    isMainAdmin: false,
    isSystem: true,
    color: 'blue',
    permissions: buildRolePermissions((m) => {
      if (['userRoles', 'userManagement', 'settings', 'purchases', 'debitNotes', 'vendors'].includes(m)) {
        return { view: false }
      }
      if (['orders', 'surgicalGuides'].includes(m)) {
        return { view: true, add: true, edit: true, import: true, export: true, print: true }
      }
      if (m === 'customers') return { view: true, add: true, edit: true, import: true, export: true }
      if (m === 'surgicalGuideProducts') return { view: true }
      if (m === 'importFeeds') return { view: true }
      if (m === 'invoices') return { view: true, print: true, bulkPrint: true, export: true }
      return { view: true, export: m === 'reports' || m === 'downloads' }
    }),
  },
  {
    id: 'ROLE-04',
    name: 'Warehouse Manager',
    description: 'Manage FDS products, purchases, stock movements, product groups/subgroups, and goods-return notes.',
    isMainAdmin: false,
    isSystem: true,
    color: 'orange',
    permissions: buildRolePermissions((m) => {
      if (['userRoles', 'userManagement', 'settings', 'tally'].includes(m)) return { view: false }
      if (['products', 'stockMovement', 'purchases', 'productGroups', 'productSubgroups', 'vendors', 'surgicalGuideProducts'].includes(m)) {
        return { view: true, add: true, edit: true, import: true, export: true, special: m === 'stockMovement' }
      }
      if (m === 'importFeeds') return { view: true }
      if (['creditNotes', 'debitNotes'].includes(m)) {
        return { view: true, add: true, edit: true, print: true, special: true }
      }
      return { view: true, export: m === 'reports' || m === 'downloads' }
    }),
  },
  {
    id: 'ROLE-05',
    name: 'Billing Operator',
    description: 'Generate invoices from Approved orders & Surgical Guides, print & bulk print A4 GST invoices.',
    isMainAdmin: false,
    isSystem: false,
    color: 'purple',
    permissions: buildRolePermissions((m) => {
      if (['dashboard', 'products', 'customers', 'downloads', 'importFeeds'].includes(m)) return { view: true }
      if (['orders', 'surgicalGuides'].includes(m)) {
        return { view: true, generateInvoice: true, print: true, bulkPrint: true }
      }
      if (m === 'invoices') {
        return { view: true, add: true, print: true, bulkPrint: true, export: true }
      }
      return { view: false }
    }),
  },
]

export const INITIAL_CHANNEL_PRICE_OVERRIDES: Record<string, Record<string, number>> = {
  'PL-03': {
    'PROD-001': 3150, // Dental Implant Fixture distributor special
    'PROD-002': 2890, // SANTA distributor special
  },
  'PL-04': {
    'PROD-001': 2990, // Dental Implant Fixture wholesale distributor rate
    'PROD-027': 20900, // Surgical Guide Kit
  },
}

const SALESPERSONS = ['Rohan Deshpande', 'Ananya Nair', 'Karan Malhotra']

export function buildSeedState(): ERPState {
  const products = INITIAL_PRODUCTS
  const batches = buildInitialBatches(products)
  const customers = INITIAL_CUSTOMERS
  const suppliers = INITIAL_SUPPLIERS

  // 1. Create 24 Sales Orders (ORD-0001..ORD-0024 across Draft, Approved, Invoiced) + Surgical Guides (SG-0001..SG-0010) + Invoices (INV-0001..)
  const salesOrders: SalesOrder[] = []
  const surgicalGuides: SurgicalGuideOrder[] = []
  const salesInvoices: SalesInvoice[] = []
  const receipts: ReceiptEntry[] = []

  const buildDemoLineItems = (
    seedOffset: number,
    count: number,
    idPrefix: string,
    partyStateCode: string
  ): LineItemBase[] => {
    const result: LineItemBase[] = []
    const usedIds = new Set<string>()
    for (let j = 0; j < count; j++) {
      let idx = (seedOffset + j * 3) % products.length
      while (usedIds.has(products[idx].id)) {
        idx = (idx + 1) % products.length
      }
      const prod = products[idx]
      usedIds.add(prod.id)
      const maxReasonableQty = Math.max(1, Math.min(8, Math.floor(prod.currentStock / 4) || 1))
      const qty = Math.min(maxReasonableQty, 1 + ((seedOffset + j) % 5))
      const batch = batches.find((b) => b.productId === prod.id && b.qtyAvailable > 0 && b.expiryDate > BASE_TODAY)
      result.push(
        calculateLineItem(
          {
            id: `${idPrefix}-${j}`,
            product: prod,
            qty,
            discountPercent: (seedOffset + j) % 4 === 0 ? 5 : 0,
            batchId: batch?.id,
            batchNumber: batch?.batchNumber,
          },
          INITIAL_COMPANY_SETTINGS.stateCode,
          partyStateCode
        )
      )
    }
    return result
  }

  for (let i = 0; i < 24; i++) {
    const cust = customers[i % customers.length]
    const orderDate = addDaysISO(BASE_TODAY, -Math.floor((23 - i) * 2.2))
    const status: SalesOrder['status'] = i >= 19 ? 'Draft' : i >= 15 ? 'Approved' : 'Invoiced'

    const itemCount = 10 + (i % 3)
    const items = buildDemoLineItems(i * 5, itemCount, `SOI-${i}`, cust.stateCode)

    const totals = calculateDocumentTotals(items)
    const orderNumber = `ORD-${String(i + 1).padStart(4, '0')}`
    const orderId = `SO-${String(i + 1).padStart(3, '0')}`
    const hasInvoice = status === 'Invoiced'
    const invSeq = salesInvoices.length + 1
    const invId = hasInvoice ? `INV-${String(invSeq).padStart(4, '0')}` : undefined
    const invNumber = hasInvoice ? `INV-${String(invSeq).padStart(4, '0')}` : undefined

    salesOrders.push({
      id: orderId,
      orderNumber,
      orderDate,
      expectedDeliveryDate: addDaysISO(orderDate, 3),
      customerId: cust.id,
      salesperson: cust.salesperson || SALESPERSONS[i % SALESPERSONS.length],
      status,
      items,
      ...totals,
      stockReserved: status === 'Approved',
      approvedBy: status !== 'Draft' ? 'Rajiv Sharma' : undefined,
      approvedAt: status !== 'Draft' ? addDaysISO(orderDate, 0) : undefined,
      deliveryChallanNumber: hasInvoice ? `DC-${String(i + 1).padStart(4, '0')}` : undefined,
      dispatchDate: hasInvoice ? addDaysISO(orderDate, 1) : undefined,
      invoiceId: invId,
      invoiceNumber: invNumber,
      notes: 'Standard dental clinic order with batch verification.',
    })

    if (hasInvoice && invId && invNumber) {
      const invoiceDate = addDaysISO(orderDate, 1)
      const dueDate = addDaysISO(invoiceDate, cust.creditDays)
      let paidAmount = 0
      if (invSeq % 5 === 0 || invSeq % 5 === 1) paidAmount = totals.grandTotal
      else if (invSeq % 5 === 2) paidAmount = Math.round(totals.grandTotal * 0.5)

      const invStatus: SalesInvoice['status'] =
        paidAmount >= totals.grandTotal
          ? 'Paid'
          : paidAmount > 0
            ? dueDate < BASE_TODAY
              ? 'Overdue'
              : 'Partially Paid'
            : dueDate < BASE_TODAY
              ? 'Overdue'
              : 'Unpaid'

      salesInvoices.push({
        id: invId,
        invoiceNumber: invNumber,
        invoiceDate,
        dueDate,
        customerId: cust.id,
        placeOfSupply: cust.state,
        placeOfSupplyCode: cust.stateCode,
        paymentTerms: `Net ${cust.creditDays} Days`,
        sourceType: 'Order',
        sourceId: orderId,
        sourceNumber: orderNumber,
        orderReference: orderNumber,
        dispatchReference: `DC-${String(i + 1).padStart(4, '0')}`,
        salesperson: cust.salesperson || SALESPERSONS[i % SALESPERSONS.length],
        items,
        ...totals,
        paidAmount,
        status: invStatus,
      })
    }
  }

  // Create 10 Surgical Guide Orders (SG-0001..SG-0010) — non-product clinical service workflow
  const sgPatients = [
    'Mr. Rajesh Deshmukh',
    'Mrs. Sunita Kulkarni',
    'Mr. Arvind Mehta',
    'Ms. Priya Nair',
    'Dr. Sameer Joshi (Self)',
    'Mrs. Kavita Shah',
    'Mr. Vikram Gokhale',
    'Mrs. Meenal Sawant',
    'Mr. Harsh Patil',
    'Ms. Anjali Rao',
  ]
  const sgCaseTypes: SurgicalGuideOrder['caseType'][] = [
    'Single Implant Guide',
    'Multiple Implant Guide',
    'Full Arch Bone-Supported',
    'Sinus / Pterygoid Guide',
    'Tooth-Supported Guide',
  ]
  const sgArches: SurgicalGuideOrder['archType'][] = ['Maxilla (Upper)', 'Mandible (Lower)', 'Dual Arch']
  const sgSystems = ['FDS Tapered Hex', 'SANTA Guided', 'Straumann BLX', 'Nobel Active']

  for (let g = 0; g < 10; g++) {
    const cust = customers[(g * 2) % customers.length]
    const orderDate = addDaysISO(BASE_TODAY, -(18 - g * 2))
    const orderStatus: SurgicalGuideOrder['orderStatus'] = g >= 8 ? 'Draft' : g >= 6 ? 'Approved' : 'Invoiced'
    const teethCount = 1 + (g % 5)
    const sgProd = INITIAL_SURGICAL_GUIDE_PRODUCTS[g % INITIAL_SURGICAL_GUIDE_PRODUCTS.length]
    const baseAmount = sgProd.defaultAmount
    const courierCharges = cust.stateCode === INITIAL_COMPANY_SETTINGS.stateCode ? 250 : 450
    const taxableAmount = baseAmount + courierCharges
    const gstRate: GSTRate = sgProd.gstRate
    const gst = calculateGST(taxableAmount, gstRate, INITIAL_COMPANY_SETTINGS.stateCode, cust.stateCode)
    const rawGrand = taxableAmount + gst.totalTax
    const grandTotal = Math.round(rawGrand)
    const roundOff = round2(grandTotal - rawGrand)
    const guideNumber = `SG-${String(g + 1).padStart(4, '0')}`
    const guideId = `SGO-${String(g + 1).padStart(3, '0')}`
    const caseType = sgCaseTypes[g % sgCaseTypes.length]
    const archType = sgArches[g % sgArches.length]
    const implantSystem = sgSystems[g % sgSystems.length]
    const scanReference = `CBCT-STL-2026-${410 + g}`
    const patientName = sgPatients[g]
    const doctorName = cust.contactPerson

    let invoiceId: string | undefined
    let invoiceNumber: string | undefined
    let invoiceStatus: SurgicalGuideOrder['invoiceStatus']

    if (orderStatus === 'Invoiced') {
      const invSeq = salesInvoices.length + 1
      invoiceId = `INV-${String(invSeq).padStart(4, '0')}`
      invoiceNumber = `INV-${String(invSeq).padStart(4, '0')}`
      const invoiceDate = addDaysISO(orderDate, 1)
      const dueDate = addDaysISO(invoiceDate, cust.creditDays)
      const paidAmount = g % 3 === 0 ? grandTotal : g % 3 === 1 ? Math.round(grandTotal * 0.5) : 0
      invoiceStatus = paidAmount >= grandTotal ? 'Paid' : paidAmount > 0 ? 'Partially Paid' : 'Unpaid'

      salesInvoices.push({
        id: invoiceId,
        invoiceNumber,
        invoiceDate,
        dueDate,
        customerId: cust.id,
        placeOfSupply: cust.state,
        placeOfSupplyCode: cust.stateCode,
        paymentTerms: `Net ${cust.creditDays} Days`,
        sourceType: 'Surgical Guide',
        sourceId: guideId,
        sourceNumber: guideNumber,
        orderReference: guideNumber,
        salesperson: cust.salesperson || SALESPERSONS[g % SALESPERSONS.length],
        items: [],
        surgicalGuideDetails: {
          patientName,
          doctorName,
          caseType,
          archType,
          implantSystem,
          teethCount,
          scanReference,
          productDescription: sgProd.name,
          hsnCode: sgProd.hsnCode,
          baseAmount,
          courierCharges,
        },
        bankAccountId: 'BNK-01',
        subtotal: taxableAmount,
        totalDiscount: 0,
        taxableAmount,
        cgstTotal: gst.cgst,
        sgstTotal: gst.sgst,
        igstTotal: gst.igst,
        roundOff,
        grandTotal,
        paidAmount,
        status: paidAmount >= grandTotal ? 'Paid' : paidAmount > 0 ? 'Partially Paid' : dueDate < BASE_TODAY ? 'Overdue' : 'Unpaid',
        notes: `${sgProd.name} (${caseType} • ${archType})`,
      })
    }

    surgicalGuides.push({
      id: guideId,
      guideNumber,
      orderDate,
      expectedDate: addDaysISO(orderDate, 4),
      customerId: cust.id,
      surgicalGuideProductId: sgProd.id,
      productDescription: sgProd.name,
      hsnCode: sgProd.hsnCode,
      patientName,
      doctorName,
      caseType,
      archType,
      implantSystem,
      teethCount,
      scanReference,
      amount: baseAmount,
      courierCharges,
      gstRate,
      taxableAmount,
      cgstTotal: gst.cgst,
      sgstTotal: gst.sgst,
      igstTotal: gst.igst,
      roundOff,
      grandTotal,
      orderStatus,
      invoiceId,
      invoiceNumber,
      invoiceStatus,
      notes: 'CBCT + Intraoral STL merged; sleeve offset verified.',
    })
  }

  // Generate 40 Receipt Transactions tied to paid/partially paid invoices
  const modes: ReceiptEntry['paymentMode'][] = ['Bank Transfer', 'UPI', 'Cheque', 'Cash', 'Card']
  const paidInvoices = salesInvoices.filter((inv) => inv.paidAmount > 0)
  for (let r = 0; r < 40; r++) {
    const targetInv = paidInvoices[r % paidInvoices.length]
    if (r < paidInvoices.length) {
      receipts.push({
        id: `RCP-${String(r + 1).padStart(3, '0')}`,
        receiptNumber: `RCP-26-${1001 + r}`,
        date: addDaysISO(targetInv.invoiceDate, 4),
        customerId: targetInv.customerId,
        paymentMode: modes[r % modes.length],
        accountName: r % modes.length === 3 ? 'Petty Cash Account' : 'HDFC Bank Current A/C',
        amountReceived: targetInv.paidAmount,
        allocations: [
          {
            invoiceId: targetInv.id,
            invoiceNumber: targetInv.invoiceNumber,
            allocatedAmount: targetInv.paidAmount,
          },
        ],
        unallocatedAmount: 0,
        transactionRef: `UTR${2609000 + r * 37}`,
        remarks: `Payment against ${targetInv.invoiceNumber}`,
      })
    } else {
      // Advance / unallocated customer receipts to make 40 total receipts
      const cust = customers[r % customers.length]
      const amt = 10000 + (r % 5) * 2500
      receipts.push({
        id: `RCP-${String(r + 1).padStart(3, '0')}`,
        receiptNumber: `RCP-26-${1001 + r}`,
        date: addDaysISO(BASE_TODAY, -(40 - r)),
        customerId: cust.id,
        paymentMode: modes[r % modes.length],
        accountName: 'HDFC Bank Current A/C',
        amountReceived: amt,
        allocations: [],
        unallocatedAmount: amt,
        transactionRef: `UPI${884100 + r * 19}`,
        remarks: 'On-account advance receipt for upcoming implant & prosthetic supply',
      })
    }
  }

  // Quotations (8)
  const quotations: Quotation[] = customers.slice(0, 8).map((cust, idx) => {
    const prod = products[(idx * 6) % products.length]
    const items = [
      calculateLineItem(
        { id: `QTI-${idx}`, product: prod, qty: 10 + idx * 2, discountPercent: 5 },
        INITIAL_COMPANY_SETTINGS.stateCode,
        cust.stateCode
      ),
    ]
    const totals = calculateDocumentTotals(items)
    return {
      id: `QT-${String(idx + 1).padStart(3, '0')}`,
      quoteNumber: `QT-26-${1001 + idx}`,
      quoteDate: addDaysISO(BASE_TODAY, -12 + idx),
      validUntil: addDaysISO(BASE_TODAY, 18 + idx),
      customerId: cust.id,
      salesperson: cust.salesperson || 'Rohan Deshpande',
      status: idx < 2 ? 'Converted' : idx < 5 ? 'Sent' : 'Accepted',
      items,
      ...totals,
      notes: 'Annual dental clinic rate quote (Demo).',
    }
  })

  // 18 Purchase Records (PUR-0001..PUR-0018) + 10 Purchase Orders + 10 GRNs + Supplier Payments
  const purchaseOrders: PurchaseOrder[] = []
  const grns: GoodsReceiptNote[] = []
  const purchaseInvoices: PurchaseInvoice[] = []
  const supplierPayments: SupplierPaymentEntry[] = []

  for (let p = 0; p < 18; p++) {
    const sup = suppliers[p % suppliers.length]
    const billDate = addDaysISO(BASE_TODAY, -Math.floor((17 - p) * 3.5))
    const prod1 = products[(p * 2) % products.length]
    const prod2 = products[(p * 2 + 5) % products.length]
    const items = [
      calculateLineItem(
        { id: `PI-${p}-1`, product: prod1, qty: 15 + (p % 10), rate: prod1.purchasePrice },
        INITIAL_COMPANY_SETTINGS.stateCode,
        sup.stateCode
      ),
      calculateLineItem(
        { id: `PI-${p}-2`, product: prod2, qty: 10 + (p % 8), rate: prod2.purchasePrice },
        INITIAL_COMPANY_SETTINGS.stateCode,
        sup.stateCode
      ),
    ]
    const totals = calculateDocumentTotals(items)
    const isPaid = p < 10
    const isPartial = !isPaid && p < 14
    const paidAmount = isPaid ? totals.grandTotal : isPartial ? Math.round(totals.grandTotal * 0.5) : 0
    const dueDate = addDaysISO(billDate, 30)
    const billNumber = `PUR-${String(p + 1).padStart(4, '0')}`

    const pi: PurchaseInvoice = {
      id: `PINV-${String(p + 1).padStart(3, '0')}`,
      billNumber,
      supplierInvoiceNumber: `VND/${sup.code}/${4100 + p}`,
      billDate,
      dueDate,
      supplierId: sup.id,
      grnReference: p < 10 ? `GRN-${String(101 + p)}` : undefined,
      items,
      taxableAmount: totals.taxableAmount,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      grandTotal: totals.grandTotal,
      paidAmount,
      status:
        paidAmount >= totals.grandTotal
          ? 'Paid'
          : paidAmount > 0
            ? dueDate < BASE_TODAY
              ? 'Overdue'
              : 'Partially Paid'
            : dueDate < BASE_TODAY
              ? 'Overdue'
              : 'Unpaid',
      notes: 'Stock inward recorded against vendor bill.',
    }
    purchaseInvoices.push(pi)

    if (p < 10) {
      const poStatus: PurchaseOrder['status'] = p < 7 ? 'Received' : 'Sent'
      purchaseOrders.push({
        id: `PO-${String(p + 1).padStart(3, '0')}`,
        poNumber: `PO-${String(p + 1).padStart(4, '0')}`,
        poDate: addDaysISO(billDate, -5),
        expectedDate: addDaysISO(billDate, 2),
        supplierId: sup.id,
        warehouseId: p % 3 === 0 ? 'WH-PUN' : 'WH-MUM',
        status: poStatus,
        items: items.map((it) => ({ ...it, receivedQty: poStatus === 'Received' ? it.qty : 0 })),
        subtotal: totals.subtotal,
        taxableAmount: totals.taxableAmount,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        grandTotal: totals.grandTotal,
      })

      if (poStatus === 'Received') {
        grns.push({
          id: `GRN-${String(grns.length + 1).padStart(3, '0')}`,
          grnNumber: `GRN-${String(101 + p)}`,
          grnDate: billDate,
          poId: `PO-${String(p + 1).padStart(3, '0')}`,
          poNumber: `PO-${String(p + 1).padStart(4, '0')}`,
          supplierId: sup.id,
          warehouseId: p % 3 === 0 ? 'WH-PUN' : 'WH-MUM',
          supplierChallanNo: `DC-SUP-${900 + p}`,
          items: items.map((it, idx) => ({
            productId: it.productId,
            sku: it.sku,
            productName: it.productName,
            qtyReceived: it.qty,
            batchNumber: `B26-${p}-${idx + 1}`,
            mfgDate: addDaysISO(billDate, -45),
            expiryDate: addDaysISO(billDate, 480),
            purchaseCost: it.rate,
            gstRate: it.gstRate,
          })),
          totalValue: totals.grandTotal,
        })
      }
    }

    if (paidAmount > 0) {
      supplierPayments.push({
        id: `SPAY-${String(supplierPayments.length + 1).padStart(3, '0')}`,
        voucherNumber: `PAY-${String(supplierPayments.length + 1).padStart(4, '0')}`,
        date: addDaysISO(billDate, 10),
        supplierId: sup.id,
        paymentMode: p % 2 === 0 ? 'Bank Transfer' : 'Cheque',
        accountName: 'HDFC Bank Current A/C',
        amountPaid: paidAmount,
        allocations: [{ purchaseInvoiceId: pi.id, billNumber: pi.billNumber, allocatedAmount: paidAmount }],
        unallocatedAmount: 0,
        transactionRef: `NEFT${770010 + p}`,
      })
    }
  }

  // Sales Returns & Credit Notes (5: mix of Goods Return & Financial Adjustment)
  const salesReturns: SalesReturn[] = []
  const creditNotes: CreditNote[] = []
  for (let sr = 0; sr < 5; sr++) {
    const inv = salesInvoices[sr % salesInvoices.length]
    const retItem = inv.items[0] || calculateLineItem({ id: `CN-FALLBACK-${sr}`, product: products[sr], qty: 2 }, INITIAL_COMPANY_SETTINGS.stateCode, '27')
    const isGoodsReturn = sr % 2 === 0
    const returnQty = isGoodsReturn ? 2 : 1
    const taxable = isGoodsReturn
      ? round2(retItem.rate * returnQty * (1 - retItem.discountPercent / 100))
      : 2500 + sr * 500
    const gst = round2((taxable * (isGoodsReturn ? retItem.gstRate : 12)) / 100)
    const cnId = `CN-${String(sr + 1).padStart(3, '0')}`
    const cnNum = `CN-${String(sr + 1).padStart(4, '0')}`
    const srId = `SR-${String(sr + 1).padStart(3, '0')}`

    if (isGoodsReturn) {
      salesReturns.push({
        id: srId,
        returnNumber: `SR-${String(sr + 1).padStart(4, '0')}`,
        returnDate: addDaysISO(inv.invoiceDate, 3),
        originalInvoiceId: inv.id,
        originalInvoiceNumber: inv.invoiceNumber,
        customerId: inv.customerId,
        reason: 'Accepted goods return - specification exchange',
        condition: 'Resalable',
        items: [
          {
            ...retItem,
            qty: returnQty,
            taxableAmount: taxable,
            cgstAmount: inv.igstTotal > 0 ? 0 : round2(gst / 2),
            sgstAmount: inv.igstTotal > 0 ? 0 : round2(gst / 2),
            igstAmount: inv.igstTotal > 0 ? gst : 0,
            totalAmount: round2(taxable + gst),
            resalable: true,
          },
        ],
        taxableAmount: taxable,
        gstTotal: gst,
        totalAmount: round2(taxable + gst),
        creditNoteId: cnId,
        creditNoteNumber: cnNum,
      })
    }

    creditNotes.push({
      id: cnId,
      creditNoteNumber: cnNum,
      date: addDaysISO(inv.invoiceDate, 3),
      customerId: inv.customerId,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      salesReturnId: isGoodsReturn ? srId : undefined,
      noteKind: isGoodsReturn ? 'Goods Return' : 'Financial Adjustment',
      affectsInventory: isGoodsReturn,
      items: isGoodsReturn
        ? [
            {
              ...retItem,
              qty: returnQty,
              taxableAmount: taxable,
              cgstAmount: inv.igstTotal > 0 ? 0 : round2(gst / 2),
              sgstAmount: inv.igstTotal > 0 ? 0 : round2(gst / 2),
              igstAmount: inv.igstTotal > 0 ? gst : 0,
              totalAmount: round2(taxable + gst),
            },
          ]
        : [],
      reason: isGoodsReturn
        ? 'Accepted clinic goods return (Stock Restored)'
        : 'Volume rebate / financial rate difference (No Stock Impact)',
      taxableAmount: taxable,
      cgstTotal: inv.igstTotal > 0 ? 0 : round2(gst / 2),
      sgstTotal: inv.igstTotal > 0 ? 0 : round2(gst / 2),
      igstTotal: inv.igstTotal > 0 ? gst : 0,
      totalAmount: round2(taxable + gst),
      adjustedAmount: round2(taxable + gst),
      status: 'Adjusted',
    })
  }

  // Debit Notes (5: mix of Goods Return to Vendor & Financial Adjustment) & legacy purchaseReturns
  const debitNotes: DebitNote[] = []
  const purchaseReturns: PurchaseReturn[] = []
  for (let dn = 0; dn < 5; dn++) {
    const pi = purchaseInvoices[dn % purchaseInvoices.length]
    const it = pi.items[0]
    const isGoodsReturn = dn % 2 === 0
    const qty = isGoodsReturn ? 2 : 1
    const taxable = isGoodsReturn ? round2(it.rate * qty) : 1800 + dn * 400
    const gst = round2((taxable * (isGoodsReturn ? it.gstRate : 12)) / 100)
    const dnNum = `DN-${String(dn + 1).padStart(4, '0')}`
    const retItem: LineItemBase = {
      ...it,
      qty,
      taxableAmount: taxable,
      cgstAmount: pi.igstTotal > 0 ? 0 : round2(gst / 2),
      sgstAmount: pi.igstTotal > 0 ? 0 : round2(gst / 2),
      igstAmount: pi.igstTotal > 0 ? gst : 0,
      totalAmount: round2(taxable + gst),
    }

    debitNotes.push({
      id: `DN-${String(dn + 1).padStart(3, '0')}`,
      debitNoteNumber: dnNum,
      date: addDaysISO(pi.billDate, 2),
      vendorId: pi.supplierId,
      purchaseInvoiceId: pi.id,
      purchaseBillNumber: pi.billNumber,
      noteKind: isGoodsReturn ? 'Goods Return' : 'Financial Adjustment',
      affectsInventory: isGoodsReturn,
      items: isGoodsReturn ? [retItem] : [],
      reason: isGoodsReturn
        ? 'Goods returned to vendor - batch / QC issue (Stock Reduced)'
        : 'Vendor price overcharge / freight adjustment (No Stock Impact)',
      taxableAmount: taxable,
      cgstTotal: pi.igstTotal > 0 ? 0 : round2(gst / 2),
      sgstTotal: pi.igstTotal > 0 ? 0 : round2(gst / 2),
      igstTotal: pi.igstTotal > 0 ? gst : 0,
      totalAmount: round2(taxable + gst),
      status: 'Adjusted',
    })

    if (isGoodsReturn) {
      purchaseReturns.push({
        id: `PR-${String(purchaseReturns.length + 1).padStart(3, '0')}`,
        debitNoteNumber: dnNum,
        date: addDaysISO(pi.billDate, 2),
        purchaseInvoiceId: pi.id,
        supplierInvoiceNumber: pi.supplierInvoiceNumber,
        supplierId: pi.supplierId,
        reason: 'Goods returned to vendor - batch / QC issue',
        items: [retItem],
        taxableAmount: taxable,
        gstTotal: gst,
        totalAmount: round2(taxable + gst),
      })
    }
  }

  // Stock Ledger Entries (Initial Opening + Purchases + Sales/Returns with Previous & Updated Stock)
  const stockLedger: StockLedgerEntry[] = []
  products.forEach((prod, idx) => {
    const openQty = prod.currentStock + 8
    stockLedger.push({
      id: `SL-OP-${idx}`,
      date: addDaysISO(BASE_TODAY, -60),
      productId: prod.id,
      warehouseId: prod.defaultWarehouseId,
      type: 'Opening Stock',
      referenceNumber: 'OPN-FY26-27',
      qtyIn: openQty,
      qtyOut: 0,
      previousStock: 0,
      updatedStock: openQty,
      runningBalance: openQty,
      unitCost: prod.purchasePrice,
      remarks: 'FY 2026-27 Opening Stock Balance',
    })
    stockLedger.push({
      id: `SL-DSP-${idx}`,
      date: addDaysISO(BASE_TODAY, -(idx % 20) - 1),
      productId: prod.id,
      warehouseId: prod.defaultWarehouseId,
      type: 'Sales Invoice',
      referenceNumber: `INV-${String((idx % 15) + 1).padStart(4, '0')}`,
      qtyIn: 0,
      qtyOut: 8,
      previousStock: openQty,
      updatedStock: prod.currentStock,
      runningBalance: prod.currentStock,
      unitCost: prod.purchasePrice,
      remarks: 'Dispatched against invoiced clinic order',
    })
  })

  purchaseInvoices.slice(0, 8).forEach((pi, idx) => {
    const it = pi.items[0]
    const prod = products.find((p) => p.id === it.productId)
    if (prod) {
      stockLedger.push({
        id: `SL-PUR-${idx}`,
        date: pi.billDate,
        productId: prod.id,
        warehouseId: prod.defaultWarehouseId,
        type: 'Purchase',
        referenceNumber: pi.billNumber,
        qtyIn: it.qty,
        qtyOut: 0,
        previousStock: Math.max(0, prod.currentStock - it.qty),
        updatedStock: prod.currentStock,
        runningBalance: prod.currentStock,
        unitCost: it.rate,
        remarks: `Stock increased from purchase ${pi.billNumber}`,
      })
    }
  })

  const stockAdjustments: StockAdjustment[] = [
    {
      id: 'ADJ-001',
      adjustmentNumber: 'ADJ-26-101',
      date: addDaysISO(BASE_TODAY, -6),
      productId: products[12].id,
      warehouseId: 'WH-MUM',
      adjustmentType: 'Damage / Expiry Write-Off',
      quantity: 2,
      reason: 'Expired blister packs quarantined during monthly audit',
    },
    {
      id: 'ADJ-002',
      adjustmentNumber: 'ADJ-26-102',
      date: addDaysISO(BASE_TODAY, -3),
      productId: products[22].id,
      warehouseId: 'WH-PUN',
      adjustmentType: 'Increase',
      quantity: 5,
      reason: 'Physical cycle count reconciliation surplus',
    },
  ]

  const stockTransfers: StockTransfer[] = [
    {
      id: 'TRF-001',
      transferNumber: 'TRF-26-101',
      date: addDaysISO(BASE_TODAY, -5),
      productId: products[0].id,
      fromWarehouseId: 'WH-MUM',
      toWarehouseId: 'WH-PUN',
      quantity: 12,
      status: 'Completed',
      remarks: 'Replenishment for Pune clinic orders',
    },
    {
      id: 'TRF-002',
      transferNumber: 'TRF-26-102',
      date: addDaysISO(BASE_TODAY, -2),
      productId: products[20].id,
      fromWarehouseId: 'WH-MUM',
      toWarehouseId: 'WH-NGP',
      quantity: 10,
      status: 'Completed',
      remarks: 'Prosthetic & abutment stock allocation for Nagpur hub',
    },
  ]

  const priceLists: PriceList[] = [
    {
      id: 'PL-01',
      name: 'Direct Dental Clinic Tier',
      customerSegment: 'Dental Clinic',
      discountPercent: 0,
      minOrderAmount: 0,
      effectiveFrom: '2026-04-01',
      status: 'Active',
      description: 'Standard list selling rate for independent dental clinics and practitioners.',
    },
    {
      id: 'PL-02',
      name: 'Hospital & Institutional Tier (8% Off)',
      customerSegment: 'Hospital',
      discountPercent: 8,
      minOrderAmount: 25000,
      effectiveFrom: '2026-04-01',
      status: 'Active',
      description: 'Volume contract pricing for multi-chair dental hospitals & colleges.',
    },
    {
      id: 'PL-03',
      name: 'Authorized Dealer Tier (12% Off)',
      customerSegment: 'Dealer',
      discountPercent: 12,
      minOrderAmount: 50000,
      effectiveFrom: '2026-04-01',
      status: 'Active',
      description: 'Regional dealer margin tier across Maharashtra & western India.',
    },
    {
      id: 'PL-04',
      name: 'Master Distributor Tier (15% Off)',
      customerSegment: 'Distributor',
      discountPercent: 15,
      minOrderAmount: 100000,
      effectiveFrom: '2026-04-01',
      status: 'Active',
      description: 'B2B wholesale distributor pricing with custom implant/kit overrides.',
    },
    {
      id: 'PL-05',
      name: 'Retail / Walk-In Counter',
      customerSegment: 'Retail Customer',
      discountPercent: 0,
      minOrderAmount: 0,
      effectiveFrom: '2026-04-01',
      status: 'Active',
      description: 'Counter sales rate card for walk-in practitioners.',
    },
  ]

  const expenses: ExpenseVoucher[] = [
    {
      id: 'EXP-01',
      voucherNumber: 'EXP-26-101',
      date: addDaysISO(BASE_TODAY, -24),
      ledgerName: 'Warehouse Rent & Cold Storage (Andheri)',
      category: 'Operating Expense',
      paymentMode: 'Bank Transfer',
      amount: 95000,
      narration: 'Monthly warehouse lease & temperature control',
    },
    {
      id: 'EXP-02',
      voucherNumber: 'EXP-26-102',
      date: addDaysISO(BASE_TODAY, -18),
      ledgerName: 'Staff Salaries & Sales Incentives',
      category: 'Salary & Admin',
      paymentMode: 'Bank Transfer',
      amount: 245000,
      narration: 'Monthly payroll for warehouse, accounts & field sales',
    },
    {
      id: 'EXP-03',
      voucherNumber: 'EXP-26-103',
      date: addDaysISO(BASE_TODAY, -11),
      ledgerName: 'Courier & Cold-Chain Logistics',
      category: 'Logistics',
      paymentMode: 'UPI',
      amount: 38400,
      narration: 'Express dental crown & implant courier dispatches across MH',
    },
    {
      id: 'EXP-04',
      voucherNumber: 'EXP-26-104',
      date: addDaysISO(BASE_TODAY, -4),
      ledgerName: 'Electricity, Internet & ERP Hosting',
      category: 'Operating Expense',
      paymentMode: 'Bank Transfer',
      amount: 24600,
      narration: 'Office & warehouse utilities',
    },
  ]

  const bySalespersonIds = (spName: string) =>
    customers.filter((c) => c.salesperson === spName).map((c) => c.id)

  const users: AppUser[] = [
    {
      id: 'USR-01',
      employeeId: 'EMP-001',
      username: 'rajiv.sharma',
      password: 'admin123',
      portalAccess: 'erp',
      name: 'Rajiv Sharma',
      email: 'rajiv.sharma@frednadental.demo',
      phone: '+91 98200 10101',
      role: 'Main Admin',
      department: 'Executive Management',
      status: 'Active',
      permissions: ['All Modules', 'User Creation', 'Role Management', 'Edit Invoiced Orders'],
      lastActive: 'Today, 10:15 AM',
    },
    {
      id: 'USR-02',
      employeeId: 'EMP-002',
      username: 'meera.joshi',
      password: 'erp123',
      portalAccess: 'erp',
      name: 'Meera Joshi',
      email: 'meera.joshi@frednadental.demo',
      phone: '+91 98200 10102',
      role: 'Accounts Manager',
      department: 'Finance & GST',
      status: 'Active',
      permissions: ['Invoices', 'Credit/Debit Notes', 'Tally XML/Excel', 'Approve Orders'],
      lastActive: 'Today, 09:42 AM',
    },
    {
      id: 'USR-03',
      employeeId: 'EMP-S01',
      username: 'rohan.d',
      password: 'sales123',
      portalAccess: 'salesman',
      assignedCustomerIds: bySalespersonIds('Rohan Deshpande'),
      canEditOwnDraftOrders: true,
      canDeleteOwnDraftOrders: true,
      canViewOutstanding: true,
      canApplyDiscount: true,
      name: 'Rohan Deshpande',
      email: 'rohan.d@frednadental.demo',
      phone: '+91 98200 10103',
      role: 'Sales Executive',
      department: 'Maharashtra B2B Sales',
      status: 'Active',
      permissions: ['Salesman App', 'Assigned Customers', 'Draft Orders'],
      lastActive: 'Yesterday',
    },
    {
      id: 'USR-06',
      employeeId: 'EMP-S02',
      username: 'ananya.n',
      password: 'sales123',
      portalAccess: 'salesman',
      assignedCustomerIds: bySalespersonIds('Ananya Nair'),
      canEditOwnDraftOrders: true,
      canDeleteOwnDraftOrders: false,
      canViewOutstanding: true,
      canApplyDiscount: true,
      name: 'Ananya Nair',
      email: 'ananya.nair@frednadental.demo',
      phone: '+91 98200 10106',
      role: 'Sales Executive',
      department: 'West & South Clinics',
      status: 'Active',
      permissions: ['Salesman App', 'Assigned Customers', 'Draft Orders'],
      lastActive: 'Today, 11:05 AM',
    },
    {
      id: 'USR-07',
      employeeId: 'EMP-S03',
      username: 'karan.m',
      password: 'sales123',
      portalAccess: 'salesman',
      assignedCustomerIds: bySalespersonIds('Karan Malhotra'),
      canEditOwnDraftOrders: true,
      canDeleteOwnDraftOrders: false,
      canViewOutstanding: false,
      canApplyDiscount: false,
      name: 'Karan Malhotra',
      email: 'karan.m@frednadental.demo',
      phone: '+91 98200 10107',
      role: 'Sales Executive',
      department: 'Gujarat & Goa Dealers',
      status: 'Active',
      permissions: ['Salesman App', 'Assigned Customers', 'Draft Orders'],
      lastActive: '2 hours ago',
    },
    {
      id: 'USR-04',
      employeeId: 'EMP-004',
      username: 'rajesh.k',
      password: 'erp123',
      portalAccess: 'erp',
      name: 'Rajesh Kulkarni',
      email: 'rajesh.k@frednadental.demo',
      phone: '+91 98200 10104',
      role: 'Warehouse Manager',
      department: 'Inventory & Dispatch',
      status: 'Active',
      permissions: ['Products', 'Purchases', 'Stock Movement', 'Goods Returns'],
      lastActive: 'Today, 08:30 AM',
    },
    {
      id: 'USR-05',
      employeeId: 'EMP-005',
      username: 'sneha.p',
      password: 'erp123',
      portalAccess: 'erp',
      name: 'Sneha Patil',
      email: 'sneha.p@frednadental.demo',
      phone: '+91 98200 10105',
      role: 'Billing Operator',
      department: 'Billing Desk',
      status: 'Active',
      permissions: ['Generate Invoices', 'Print & Bulk Print'],
      lastActive: '2 days ago',
    },
  ]

  const salesmanIdByName = new Map(users.map((u) => [u.name, u.id]))
  salesOrders.forEach((o) => {
    o.salesmanUserId = salesmanIdByName.get(o.salesperson)
  })

  const auditTrail: AuditLogEntry[] = [
    {
      id: 'AUD-001',
      timestamp: `${BASE_TODAY} 10:12`,
      userId: 'USR-01',
      userName: 'Rajiv Sharma',
      userRole: 'Main Admin',
      module: 'Orders',
      action: 'Approved Order',
      referenceNumber: salesOrders.find((o) => o.status === 'Approved')?.orderNumber || 'ORD-0016',
      details: 'Order reviewed and approved for invoice generation.',
    },
    {
      id: 'AUD-002',
      timestamp: `${BASE_TODAY} 09:45`,
      userId: 'USR-02',
      userName: 'Meera Joshi',
      userRole: 'Accounts Manager',
      module: 'Invoices',
      action: 'Generated Invoice',
      referenceNumber: salesInvoices[0]?.invoiceNumber || 'INV-0001',
      details: 'Converted approved order to GST Tax Invoice.',
    },
    {
      id: 'AUD-003',
      timestamp: `${addDaysISO(BASE_TODAY, -1)} 17:20`,
      userId: 'USR-04',
      userName: 'Rajesh Kulkarni',
      userRole: 'Warehouse Manager',
      module: 'Purchases',
      action: 'Purchase Stock Inward',
      referenceNumber: purchaseInvoices[purchaseInvoices.length - 1]?.billNumber || 'PUR-0018',
      details: 'Recorded vendor purchase and increased product stock.',
    },
    {
      id: 'AUD-004',
      timestamp: `${addDaysISO(BASE_TODAY, -2)} 15:05`,
      userId: 'USR-02',
      userName: 'Meera Joshi',
      userRole: 'Accounts Manager',
      module: 'Surgical Guide',
      action: 'Generated SG Invoice',
      referenceNumber: surgicalGuides[0]?.invoiceNumber || 'INV-0016',
      details: `Generated GST invoice for Surgical Guide ${surgicalGuides[0]?.guideNumber || 'SG-0001'}.`,
    },
  ]

  const downloads: DownloadItem[] = [
    {
      id: 'DL-001',
      fileName: `${salesInvoices[0]?.invoiceNumber || 'INV-0001'}.pdf`,
      fileType: 'Invoice PDF',
      generatedAt: `${BASE_TODAY} 09:46`,
      generatedBy: 'Meera Joshi',
      module: 'Invoices',
      recordCount: 1,
      downloadKind: 'invoice-pdf',
      payload: salesInvoices[0]?.id || '',
    },
    {
      id: 'DL-002',
      fileName: 'fds-tally-vouchers-fy26-27.xml',
      fileType: 'Tally XML',
      generatedAt: `${addDaysISO(BASE_TODAY, -1)} 18:10`,
      generatedBy: 'Meera Joshi',
      module: 'Tally Reports / Exports',
      recordCount: salesInvoices.length,
      downloadKind: 'text',
      payload: '',
    },
    {
      id: 'DL-003',
      fileName: 'fds-products-stock-summary.xlsx',
      fileType: 'Excel Export',
      generatedAt: `${addDaysISO(BASE_TODAY, -2)} 11:30`,
      generatedBy: 'Rajesh Kulkarni',
      module: 'Reports',
      recordCount: products.length,
      downloadKind: 'excel-json',
      payload: JSON.stringify(
        products.map((p) => ({
          SKU: p.sku,
          'Product Name': p.name,
          'Product Group': p.category,
          'Product Subgroup': p.productSubgroup || '-',
          UOM: p.uom,
          'Purchase Price': p.purchasePrice,
          'Selling Price': p.sellingPrice,
          'Available Stock': p.currentStock,
        }))
      ),
    },
  ]

  const notifications: AppNotification[] = [
    {
      id: 'NOTIF-1',
      title: 'Draft Orders Pending Approval',
      message: `${salesOrders.filter((o) => o.status === 'Draft').length} orders and ${surgicalGuides.filter((g) => g.orderStatus === 'Draft').length} surgical guides are in Draft status.`,
      severity: 'info',
      timestamp: '10 mins ago',
      read: false,
      route: '/orders',
    },
    {
      id: 'NOTIF-2',
      title: 'Low Stock Alert on FDS Dental SKUs',
      message: 'Surgical Guide Kit (1), Convinient Kit (5), Surgical Kit (5) & Multi Abutment Outer Screw (12) are below reorder level.',
      severity: 'danger',
      timestamp: '35 mins ago',
      read: false,
      route: '/products?tab=low',
    },
    {
      id: 'NOTIF-3',
      title: 'Overdue Customer Invoices',
      message: 'Multiple B2B clinic invoices have crossed credit days.',
      severity: 'warning',
      timestamp: '2 hours ago',
      read: false,
      route: '/invoices',
    },
    {
      id: 'NOTIF-4',
      title: 'FDS ERP Demo Ready',
      message: 'Loaded 43 FDS products (13,257 units), Orders (ORD), Surgical Guides (SG), Invoices (INV), Purchases, Credit/Debit Notes & Tally exports.',
      severity: 'success',
      timestamp: 'Today',
      read: true,
      route: '/',
    },
  ]

  const importFeeds: ImportFeedItem[] = [
    {
      id: 'IMP-0005',
      importType: 'Surgical Guides',
      uploadedFileName: 'sg-cases-batch-nov-validation.xlsx',
      uploadedBy: 'Dr. Rajiv Sharma',
      uploadedAt: `${BASE_TODAY} 11:20`,
      totalRecords: 3,
      successfulRecords: 3,
      failedRecords: 0,
      status: 'Completed',
      moduleKey: 'surgicalGuides',
      originalRows: [
        { Date: BASE_TODAY, 'Customer Code': 'C-1001', 'Product Code': 'SGP-001', Amount: 5500, 'Courier Charges': 250 },
        { Date: BASE_TODAY, 'Customer Code': 'C-1003', 'Product Code': 'SGP-002', Amount: 8500, 'Courier Charges': 250 },
        { Date: BASE_TODAY, 'Customer Code': 'C-1005', 'Product Code': 'SGP-004', Amount: 18500, 'Courier Charges': 450 },
      ],
      successfulRows: [
        { rowNumber: 2, status: 'valid', summaryLabel: 'C-1001 • SGP-001 • ₹5,750', raw: { Date: BASE_TODAY, 'Customer Code': 'C-1001', 'Product Code': 'SGP-001', Amount: 5500, 'Courier Charges': 250 } },
        { rowNumber: 3, status: 'valid', summaryLabel: 'C-1003 • SGP-002 • ₹8,750', raw: { Date: BASE_TODAY, 'Customer Code': 'C-1003', 'Product Code': 'SGP-002', Amount: 8500, 'Courier Charges': 250 } },
        { rowNumber: 4, status: 'valid', summaryLabel: 'C-1005 • SGP-004 • ₹18,950', raw: { Date: BASE_TODAY, 'Customer Code': 'C-1005', 'Product Code': 'SGP-004', Amount: 18500, 'Courier Charges': 450 } },
      ],
      failedRows: [],
    },
    {
      id: 'IMP-0004',
      importType: 'Orders',
      uploadedFileName: 'b2b-orders-west-zone-validated.xlsx',
      uploadedBy: 'Rohan Deshpande',
      uploadedAt: `${addDaysISO(BASE_TODAY, -1)} 16:42`,
      totalRecords: 4,
      successfulRecords: 3,
      failedRecords: 1,
      status: 'Completed with Errors',
      moduleKey: 'orders',
      originalRows: [
        { 'Customer Code': 'C-1001', SKU: 'FDS-IMP-001', Qty: 5, Rate: 3450, 'Order Date': addDaysISO(BASE_TODAY, -1) },
        { 'Customer Code': 'C-1002', SKU: 'FDS-ABT-004', Qty: 10, Rate: 1450, 'Order Date': addDaysISO(BASE_TODAY, -1) },
        { 'Customer Code': 'C-1004', SKU: 'FDS-GRF-034', Qty: 4, Rate: 2800, 'Order Date': addDaysISO(BASE_TODAY, -1) },
        { 'Customer Code': 'C-9999', SKU: 'FDS-IMP-001', Qty: 2, Rate: 3450, 'Order Date': addDaysISO(BASE_TODAY, -1) },
      ],
      successfulRows: [
        { rowNumber: 2, status: 'valid', summaryLabel: 'C-1001 • FDS-IMP-001 × 5', raw: { 'Customer Code': 'C-1001', SKU: 'FDS-IMP-001', Qty: 5, Rate: 3450 } },
        { rowNumber: 3, status: 'valid', summaryLabel: 'C-1002 • FDS-ABT-004 × 10', raw: { 'Customer Code': 'C-1002', SKU: 'FDS-ABT-004', Qty: 10, Rate: 1450 } },
        { rowNumber: 4, status: 'valid', summaryLabel: 'C-1004 • FDS-GRF-034 × 4', raw: { 'Customer Code': 'C-1004', SKU: 'FDS-GRF-034', Qty: 4, Rate: 2800 } },
      ],
      failedRows: [
        { rowNumber: 5, status: 'invalid', reason: 'Customer Code "C-9999" does not exist in Customers master.', summaryLabel: 'C-9999 • FDS-IMP-001', raw: { 'Customer Code': 'C-9999', SKU: 'FDS-IMP-001', Qty: 2, Rate: 3450 } },
      ],
    },
    {
      id: 'IMP-0003',
      importType: 'Products',
      uploadedFileName: 'fds-stock-catalog-sync-validated.xlsx',
      uploadedBy: 'Vikram Kulkarni',
      uploadedAt: `${addDaysISO(BASE_TODAY, -3)} 10:15`,
      totalRecords: 2,
      successfulRecords: 2,
      failedRecords: 0,
      status: 'Completed',
      moduleKey: 'products',
      originalRows: [
        { SKU: 'FDS-IMP-001', Name: 'Dental Implant Fixture', Group: 'Dental Implants', Subgroup: 'Implant Fixtures', Stock: 120 },
        { SKU: 'FDS-GRF-034', Name: 'Freossi Bone Void Filler 0.5cc', Group: 'Bone Grafts', Subgroup: 'Bone Graft Granules', Stock: 85 },
      ],
      successfulRows: [
        { rowNumber: 2, status: 'valid', summaryLabel: 'FDS-IMP-001 — Dental Implant Fixture', raw: { SKU: 'FDS-IMP-001', Name: 'Dental Implant Fixture', Stock: 120 } },
        { rowNumber: 3, status: 'valid', summaryLabel: 'FDS-GRF-034 — Freossi Bone Void Filler 0.5cc', raw: { SKU: 'FDS-GRF-034', Name: 'Freossi Bone Void Filler 0.5cc', Stock: 85 } },
      ],
      failedRows: [],
    },
    {
      id: 'IMP-0002',
      importType: 'Customers',
      uploadedFileName: 'pune-clinics-onboarding-validated.xlsx',
      uploadedBy: 'Meera Nair',
      uploadedAt: `${addDaysISO(BASE_TODAY, -5)} 14:05`,
      totalRecords: 2,
      successfulRecords: 0,
      failedRecords: 2,
      status: 'Failed',
      moduleKey: 'customers',
      originalRows: [
        { Code: 'C-1001', 'Customer Name': 'Apex Implant & Prostho Center', GSTIN: '27AABCA1234A1Z5' },
        { Code: 'C-1002', 'Customer Name': 'SmileCare Dental Studio', GSTIN: 'INVALID-GST' },
      ],
      successfulRows: [],
      failedRows: [
        { rowNumber: 2, status: 'duplicate', reason: 'Duplicate Customer Code "C-1001"', summaryLabel: 'C-1001 — Apex Implant & Prostho Center', raw: { Code: 'C-1001', 'Customer Name': 'Apex Implant & Prostho Center' } },
        { rowNumber: 3, status: 'invalid', reason: 'Duplicate Customer Code "C-1002" & invalid GSTIN format', summaryLabel: 'C-1002 — SmileCare Dental Studio', raw: { Code: 'C-1002', 'Customer Name': 'SmileCare Dental Studio' } },
      ],
    },
  ]

  return {
    products,
    productGroups: INITIAL_PRODUCT_GROUPS,
    productSubgroups: INITIAL_PRODUCT_SUBGROUPS,
    surgicalGuideProducts: INITIAL_SURGICAL_GUIDE_PRODUCTS,
    customers,
    suppliers,
    warehouses: INITIAL_WAREHOUSES,
    batches,
    stockLedger: stockLedger.sort((a, b) => b.date.localeCompare(a.date)),
    salesOrders: salesOrders.sort((a, b) => b.orderNumber.localeCompare(a.orderNumber)),
    surgicalGuides: surgicalGuides.sort((a, b) => b.guideNumber.localeCompare(a.guideNumber)),
    quotations,
    salesInvoices: salesInvoices.sort((a, b) => b.invoiceNumber.localeCompare(a.invoiceNumber)),
    salesReturns,
    creditNotes: creditNotes.sort((a, b) => b.creditNoteNumber.localeCompare(a.creditNoteNumber)),
    debitNotes: debitNotes.sort((a, b) => b.debitNoteNumber.localeCompare(a.debitNoteNumber)),
    purchaseOrders,
    grns,
    purchaseInvoices: purchaseInvoices.sort((a, b) => b.billNumber.localeCompare(a.billNumber)),
    purchaseReturns,
    receipts: receipts.sort((a, b) => b.date.localeCompare(a.date)),
    supplierPayments,
    stockAdjustments,
    stockTransfers,
    priceLists,
    channelPriceOverrides: INITIAL_CHANNEL_PRICE_OVERRIDES,
    expenses,
    companySettings: INITIAL_COMPANY_SETTINGS,
    bankAccounts: INITIAL_BANK_ACCOUNTS,
    users,
    roles: INITIAL_ROLES,
    activeUserId: 'USR-01',
    authSession: {
      authenticated: false,
      portal: null,
      userId: null,
    },
    auditTrail,
    importFeeds,
    downloads,
    notifications,
  }
}
