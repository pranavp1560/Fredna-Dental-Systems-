import type {
  AppNotification,
  AppUser,
  CompanySettings,
  CreditNote,
  Customer,
  ERPState,
  ExpenseVoucher,
  GoodsReceiptNote,
  GSTRate,
  LineItemBase,
  PriceList,
  Product,
  ProductBatch,
  ProductCategory,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  Quotation,
  ReceiptEntry,
  SalesInvoice,
  SalesOrder,
  SalesOrderStatus,
  SalesReturn,
  StockAdjustment,
  StockLedgerEntry,
  StockTransfer,
  Supplier,
  SupplierPaymentEntry,
  UnitOfMeasurement,
  Warehouse,
} from '@/types/erp'
import { addDaysISO, toISODate } from '@/lib/formatters'
import { calculateDocumentTotals, calculateLineItem, round2 } from '@/lib/erp-engine'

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
  invoicePrefix: 'FDS/26-27/',
  orderPrefix: 'SO-26-',
  quotePrefix: 'QT-26-',
  poPrefix: 'PO-26-',
  receiptPrefix: 'RCP-26-',
  defaultTerms:
    '1. Goods once sold & sterile seal opened will not be taken back.\n2. Subject to Mumbai Jurisdiction.\n3. Interest @18% p.a. will be charged on overdue invoices beyond due date.\n4. Demo Presentation Document — Not a statutory tax invoice.',
  financialYearStart: '2026-04-01',
  financialYearEnd: '2027-03-31',
  activeBranchId: 'BR-MUM',
}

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

// 85 realistic dental products across all 8 required categories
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
  // Dental Crowns (11)
  ['PFM Porcelain Fused to Metal Crown - Anterior', 'Dental Crowns', 'Fredna Lab Series', '90212900', 12, 'PCS', 1150, 1850, 2200, 30, 85, true, false],
  ['PFM Porcelain Fused to Metal Crown - Posterior', 'Dental Crowns', 'Fredna Lab Series', '90212900', 12, 'PCS', 1200, 1950, 2350, 30, 92, true, false],
  ['Full Metal Ni-Cr Cast Crown', 'Dental Crowns', 'Fredna Lab Series', '90212900', 12, 'PCS', 650, 1100, 1400, 25, 64, true, false],
  ['Monolithic Full Contour Crown - Shade A2', 'Dental Crowns', 'Ivoclar Vivadent', '90212900', 12, 'PCS', 2100, 3200, 3800, 20, 48, true, false],
  ['Pediatric Strip Crown Kit (64 Assorted)', 'Dental Crowns', '3M ESPE', '90212900', 12, 'KIT', 4800, 6900, 7800, 10, 14, true, true],
  ['Temporary Polycarbonate Crown Refill - Central', 'Dental Crowns', '3M ESPE', '90212900', 12, 'BOX', 950, 1450, 1750, 15, 11, true, true],
  ['PMMA CAD/CAM Temporary Crown Bridge Block', 'Dental Crowns', 'Fredna Lab Series', '90212900', 12, 'PCS', 1400, 2250, 2700, 20, 52, true, false],
  ['Cobalt-Chromium Laser Sintered Crown', 'Dental Crowns', 'Dentsply Sirona', '90212900', 12, 'PCS', 1350, 2150, 2550, 25, 40, true, false],
  ['Titanium Custom Implant Crown Blank', 'Dental Crowns', 'Straumann', '90212900', 12, 'PCS', 3400, 5200, 6100, 12, 18, true, false],
  ['Pre-veneered Pediatric Anterior Crown', 'Dental Crowns', 'NuSmile Demo', '90212900', 12, 'PCS', 1250, 1900, 2300, 20, 8, true, true],
  ['Gold-Plated Demonstration Typodont Crown', 'Dental Crowns', 'Fredna Lab Series', '90212900', 12, 'PCS', 800, 1350, 1650, 15, 29, false, false],

  // Dental Caps (10)
  ['Stainless Steel Primary Molar Cap - Upper Left', 'Dental Caps', '3M ESPE', '90212900', 12, 'BOX', 1650, 2450, 2900, 20, 54, true, true],
  ['Stainless Steel Primary Molar Cap - Lower Right', 'Dental Caps', '3M ESPE', '90212900', 12, 'BOX', 1650, 2450, 2900, 20, 47, true, true],
  ['Pre-Crimped Kids Dental Cap Assortment (48 Caps)', 'Dental Caps', 'Shofu', '90212900', 12, 'KIT', 5200, 7400, 8500, 8, 12, true, true],
  ['Iso-Form Tin-Silver Temporary Molar Cap (Box/5)', 'Dental Caps', '3M ESPE', '90212900', 12, 'BOX', 1300, 1980, 2400, 15, 26, true, true],
  ['Zirconia Pediatric Anterior Dental Cap', 'Dental Caps', 'Fredna Lab Series', '90212900', 12, 'PCS', 1450, 2200, 2650, 20, 38, true, false],
  ['Preformed Aluminum Temporary Dental Cap (100s)', 'Dental Caps', 'Coltene', '90212900', 12, 'BOX', 1100, 1650, 1950, 18, 9, true, true],
  ['Anodized Titanium Healing Cap 4.5mm', 'Dental Caps', 'Nobel Biocare', '90212900', 12, 'PCS', 1900, 2950, 3500, 20, 41, true, true],
  ['Prosthetic Cover Screw & Healing Cap Set', 'Dental Caps', 'Straumann', '90212900', 12, 'SET', 2300, 3550, 4200, 15, 24, true, true],
  ['Polycarbonate Preformed Canine Cap (Box/10)', 'Dental Caps', 'Directa Demo', '90212900', 12, 'BOX', 890, 1380, 1650, 15, 31, true, false],
  ['Laser-Marked Stainless Steel Cap Refill D4', 'Dental Caps', '3M ESPE', '90212900', 12, 'PACK', 780, 1180, 1450, 25, 19, true, true],

  // Teeth Aligners (10)
  ['Fredna Clear Aligner 0.75mm PETG Sheet (Pack/20)', 'Teeth Aligners', 'Fredna Align', '39206190', 18, 'PACK', 2400, 3600, 4200, 25, 68, true, true],
  ['Fredna Multi-Layer TPU Aligner Foil 0.8mm (Pack/20)', 'Teeth Aligners', 'Fredna Align', '39206190', 18, 'PACK', 3200, 4800, 5600, 20, 44, true, true],
  ['Clear Aligner Full-Arch Treatment Kit (Stage 1-14)', 'Teeth Aligners', 'Fredna Align', '90211000', 12, 'KIT', 14500, 22500, 28000, 5, 16, true, true],
  ['Clear Aligner Lite Arch Kit (Stage 1-7)', 'Teeth Aligners', 'Fredna Align', '90211000', 12, 'KIT', 8500, 13500, 16500, 8, 22, true, true],
  ['Ortho Retainer Thermoforming Hard Sheet 1.0mm', 'Teeth Aligners', 'Scheu Demo', '39206190', 18, 'PACK', 1900, 2900, 3400, 20, 35, true, true],
  ['Night Guard Dual-Laminate Splint Sheet (Pack/10)', 'Teeth Aligners', 'Fredna Align', '39206190', 18, 'PACK', 1750, 2650, 3200, 15, 10, true, true],
  ['Aligner Chewies & Seating Sticks (Box/50)', 'Teeth Aligners', 'Fredna Align', '90184900', 12, 'BOX', 650, 1050, 1300, 25, 72, true, false],
  ['Aligner Retrieval Hook & Case Patient Pack (25s)', 'Teeth Aligners', 'Fredna Align', '90184900', 12, 'BOX', 1200, 1850, 2250, 20, 55, false, false],
  ['IPR Interproximal Reduction Strip Kit', 'Teeth Aligners', 'Dentsply Sirona', '90184900', 12, 'KIT', 2800, 4250, 4950, 12, 18, true, false],
  ['Aligner Attachment Composite Template Resin', 'Teeth Aligners', '3M ESPE', '30064000', 12, 'TUBE', 1450, 2200, 2600, 15, 11, true, true],

  // Zirconia Products (11)
  ['Multilayer Translucent Zirconia Disc 98x14mm A1', 'Zirconia Products', 'Ivoclar Vivadent', '69091990', 18, 'PCS', 6800, 9800, 11500, 12, 28, true, false],
  ['Multilayer Translucent Zirconia Disc 98x16mm A2', 'Zirconia Products', 'Ivoclar Vivadent', '69091990', 18, 'PCS', 7200, 10400, 12200, 12, 34, true, false],
  ['High-Strength HT Zirconia Milling Blank 98x18mm', 'Zirconia Products', 'Aidite Demo', '69091990', 18, 'PCS', 5100, 7600, 9000, 15, 42, true, false],
  ['Ultra-Translucent Anterior Zirconia Disc 98x14mm BL2', 'Zirconia Products', 'Aidite Demo', '69091990', 18, 'PCS', 7400, 10900, 12800, 10, 19, true, false],
  ['Pre-Shaded Zirconia CAD Block C14 A2 (Pack/5)', 'Zirconia Products', 'Dentsply Sirona', '69091990', 18, 'PACK', 8900, 12800, 14900, 8, 14, true, false],
  ['Zirconia Coloration Liquid Set (16 Vita Shades)', 'Zirconia Products', 'Ivoclar Vivadent', '38220090', 12, 'SET', 6200, 8900, 10500, 8, 6, true, true],
  ['Zirconia Diamond Polishing Kit (Lab HP)', 'Zirconia Products', 'Shofu', '90184900', 12, 'KIT', 2900, 4350, 5100, 12, 24, false, false],
  ['Full-Arch All-on-4 Zirconia Bridge Blank 98x22mm', 'Zirconia Products', 'Fredna Lab Series', '69091990', 18, 'PCS', 8500, 12500, 14500, 8, 17, true, false],
  ['Zirconia Bonding Primer 5ml Bottle', 'Zirconia Products', 'GC Dental', '30064000', 12, 'ML', 1950, 2950, 3450, 15, 9, true, true],
  ['Sintering Beads Yttria-Stabilized Zirconia 200gm', 'Zirconia Products', 'Ivoclar Vivadent', '69091990', 18, 'GM', 3100, 4600, 5400, 10, 21, false, false],
  ['Pre-Sintered Zirconia Implant Abutment Blank', 'Zirconia Products', 'Straumann', '90212900', 12, 'PCS', 3600, 5400, 6300, 10, 15, true, false],

  // Ceramic Products (10)
  ['IPS e.max Press Lithium Disilicate Ingots MT A2 (5s)', 'Ceramic Products', 'Ivoclar Vivadent', '30064000', 12, 'BOX', 7800, 11200, 13000, 10, 22, true, false],
  ['IPS e.max CAD Glass-Ceramic Block C14 HT A1 (5s)', 'Ceramic Products', 'Ivoclar Vivadent', '30064000', 12, 'BOX', 9400, 13400, 15500, 10, 18, true, false],
  ['Porcelain Dentin Powder Shade A2 20gm', 'Ceramic Products', 'Shofu', '30064000', 12, 'GM', 1850, 2750, 3200, 15, 31, true, true],
  ['Porcelain Enamel Translucent Powder E2 20gm', 'Ceramic Products', 'Shofu', '30064000', 12, 'GM', 1900, 2850, 3300, 15, 25, true, true],
  ['Ceramic Glaze & Stain Paste Kit (12 Shades)', 'Ceramic Products', 'Ivoclar Vivadent', '30064000', 12, 'KIT', 8200, 11800, 13800, 6, 9, true, true],
  ['Feldspathic Porcelain Veneer Milling Block (5s)', 'Ceramic Products', 'Vita Demo', '30064000', 12, 'BOX', 6900, 9950, 11600, 8, 13, true, false],
  ['Hydrofluoric Acid Porcelain Etchant Gel 9.5%', 'Ceramic Products', 'Coltene', '30064000', 12, 'TUBE', 780, 1250, 1500, 20, 14, true, true],
  ['Silane Coupling Agent Ceramic Bond 5ml', 'Ceramic Products', '3M ESPE', '30064000', 12, 'ML', 1450, 2200, 2600, 18, 29, true, true],
  ['Phosphate Bonded Ceramic Investment Powder 2kg', 'Ceramic Products', 'Ivoclar Vivadent', '34070010', 18, 'PACK', 2400, 3550, 4200, 12, 27, true, true],
  ['Ceramic Veneer Cementation Try-In Paste Kit', 'Ceramic Products', '3M ESPE', '30064000', 12, 'KIT', 5600, 8100, 9500, 6, 7, true, true],

  // Dental Implants (11)
  ['Titanium Bone Level Tapered Implant 4.1x10mm', 'Dental Implants', 'Straumann', '90212900', 5, 'PCS', 9800, 14500, 17500, 15, 32, true, true],
  ['Titanium Bone Level Tapered Implant 3.3x12mm', 'Dental Implants', 'Straumann', '90212900', 5, 'PCS', 9800, 14500, 17500, 15, 24, true, true],
  ['Conical Connection Internal Hex Implant 4.3x11.5mm', 'Dental Implants', 'Nobel Biocare', '90212900', 5, 'PCS', 10500, 15600, 18500, 12, 19, true, true],
  ['Astra Tech EV OsseoSpeed Implant 4.2x11mm', 'Dental Implants', 'Dentsply Sirona', '90212900', 5, 'PCS', 8900, 13200, 15800, 12, 27, true, true],
  ['Fredna Economy SLA Surface Implant 3.75x10mm', 'Dental Implants', 'Fredna Implant', '90212900', 5, 'PCS', 3400, 5600, 6800, 25, 65, true, true],
  ['Multi-Unit Angled Abutment 30 Degree Ti', 'Dental Implants', 'Straumann', '90212900', 5, 'PCS', 4200, 6400, 7600, 10, 18, true, false],
  ['Closed Tray Implant Impression Coping', 'Dental Implants', 'Nobel Biocare', '90184900', 12, 'PCS', 1450, 2250, 2700, 20, 44, true, false],
  ['Lab Titanium Implant Analog (Pack/5)', 'Dental Implants', 'Fredna Implant', '90184900', 12, 'PACK', 1800, 2800, 3400, 15, 36, false, false],
  ['Implant Surgical Cassette & Torque Ratchet Kit', 'Dental Implants', 'Fredna Implant', '90184900', 12, 'KIT', 24000, 34500, 41000, 3, 5, true, false],
  ['Synthetic Bone Graft Particulate 0.5cc', 'Dental Implants', 'Dentsply Sirona', '30064000', 12, 'PCS', 3200, 4850, 5800, 15, 11, true, true],
  ['Resorbable Collagen GTR Membrane 15x20mm', 'Dental Implants', 'Straumann', '30064000', 12, 'PCS', 4100, 6200, 7400, 10, 9, true, true],

  // Dental Consumables (12)
  ['Filtek Z350 XT Universal Composite Syringe A2 4g', 'Dental Consumables', '3M ESPE', '30064000', 12, 'TUBE', 1650, 2450, 2850, 35, 78, true, true],
  ['Filtek Z350 XT Universal Composite Syringe A3 4g', 'Dental Consumables', '3M ESPE', '30064000', 12, 'TUBE', 1650, 2450, 2850, 30, 54, true, true],
  ['Single Bond Universal Adhesive 5ml Bottle', 'Dental Consumables', '3M ESPE', '30064000', 12, 'ML', 2350, 3450, 3990, 25, 42, true, true],
  ['Fuji IX GP Glass Ionomer Restorative Pack', 'Dental Consumables', 'GC Dental', '30064000', 12, 'PACK', 2100, 3150, 3650, 25, 62, true, true],
  ['Fuji I Luting Glass Ionomer Cement 35g+20ml', 'Dental Consumables', 'GC Dental', '30064000', 12, 'BOX', 1550, 2350, 2750, 25, 39, true, true],
  ['Septanest 4% Articaine Cartridges (Box/50)', 'Dental Consumables', 'Septodont', '30049099', 12, 'BOX', 1850, 2650, 3100, 40, 24, true, true],
  ['Lignospan Special 2% Lidocaine Cartridges (50s)', 'Dental Consumables', 'Septodont', '30049099', 12, 'BOX', 1450, 2150, 2500, 40, 88, true, true],
  ['Speedex Polyvinyl Siloxane Putty + Light Body Kit', 'Dental Consumables', 'Coltene', '34070010', 18, 'KIT', 2250, 3350, 3900, 20, 46, true, true],
  ['Alginate Chromatic Impression Powder 450g', 'Dental Consumables', 'GC Dental', '34070010', 18, 'PACK', 420, 680, 820, 50, 115, true, true],
  ['Sodium Hypochlorite 5.25% Endo Irrigant 500ml', 'Dental Consumables', 'Septodont', '30049099', 12, 'ML', 240, 390, 480, 40, 18, true, true],
  ['37% Phosphoric Acid Etchant Syringe (Pack/4)', 'Dental Consumables', 'Coltene', '30064000', 12, 'PACK', 520, 850, 1050, 35, 67, true, true],
  ['ProTaper Gold Rotary NiTi Files Assorted (6s)', 'Dental Consumables', 'Dentsply Sirona', '90184900', 12, 'PACK', 2400, 3550, 4150, 30, 51, true, false],

  // Dental Accessories (10)
  ['Mani Diamond FG Air-Rotor Burs Assorted (Pack/10)', 'Dental Accessories', 'Mani', '90184900', 12, 'PACK', 750, 1180, 1400, 40, 94, false, false],
  ['LED Wireless Curing Light 1600mW/cm2', 'Dental Accessories', 'Woodpecker Demo', '90184900', 12, 'PCS', 4200, 6500, 7800, 8, 15, true, false],
  ['NSK Style Push-Button High Speed Handpiece', 'Dental Accessories', 'Fredna Equip', '90184900', 12, 'PCS', 3600, 5400, 6400, 10, 21, true, false],
  ['Autoclave Sterilization Pouches 90x260mm (200s)', 'Dental Accessories', 'Fredna Care', '48194000', 18, 'BOX', 380, 620, 750, 50, 140, false, true],
  ['Powder-Free Nitrile Dental Gloves Medium (100s)', 'Dental Accessories', 'Fredna Care', '40151900', 12, 'BOX', 320, 520, 650, 80, 210, true, true],
  ['Dental Micro-Applicator Brush Tips (Box/400)', 'Dental Accessories', 'Coltene', '90184900', 12, 'BOX', 290, 480, 580, 45, 86, false, false],
  ['Saliva Ejector Disposable Tips Clear (Pack/100)', 'Dental Accessories', 'Fredna Care', '90184900', 12, 'PACK', 140, 240, 300, 60, 165, false, false],
  ['Dental Bib Waterproof 3-Ply Blue (Pack/125)', 'Dental Accessories', 'Fredna Care', '48189000', 12, 'PACK', 280, 460, 550, 50, 112, false, false],
  ['Endo Gauge Ruler & Clean Stand Autoclavable', 'Dental Accessories', 'Dentsply Sirona', '90184900', 12, 'PCS', 620, 980, 1200, 15, 29, false, false],
  ['Vita Classical 16-Shade Dental Guide', 'Dental Accessories', 'Vita Demo', '90184900', 12, 'PCS', 3900, 5800, 6800, 6, 4, false, false],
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

  const catPrefix: Record<ProductCategory, string> = {
    'Dental Crowns': 'CRW',
    'Dental Caps': 'CAP',
    'Teeth Aligners': 'ALN',
    'Zirconia Products': 'ZIR',
    'Ceramic Products': 'CER',
    'Dental Implants': 'IMP',
    'Dental Consumables': 'CON',
    'Dental Accessories': 'ACC',
  }

  return {
    id: `PROD-${String(idx + 1).padStart(3, '0')}`,
    sku: `FDS-${catPrefix[category]}-${String(101 + idx)}`,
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
    reservedStock: idx % 7 === 0 ? Math.min(4, Math.floor(currentStock * 0.1)) : 0,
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

const SALESPERSONS = ['Rohan Deshpande', 'Ananya Nair', 'Karan Malhotra']

export function buildSeedState(): ERPState {
  const products = INITIAL_PRODUCTS
  const batches = buildInitialBatches(products)
  const customers = INITIAL_CUSTOMERS
  const suppliers = INITIAL_SUPPLIERS

  // 1. Create 50 Sales Orders + 60 Sales Invoices + 40 Receipts coherently
  const salesOrders: SalesOrder[] = []
  const salesInvoices: SalesInvoice[] = []
  const receipts: ReceiptEntry[] = []

  const statusesForOrders: SalesOrderStatus[] = [
    'Completed',
    'Completed',
    'Invoiced',
    'Invoiced',
    'Dispatched',
    'Processing',
    'Confirmed',
    'Draft',
  ]

  for (let i = 0; i < 50; i++) {
    const cust = customers[i % customers.length]
    const orderDate = addDaysISO(BASE_TODAY, -Math.floor((49 - i) * 1.8))
    const status = i >= 46 ? 'Draft' : i >= 43 ? 'Confirmed' : i >= 40 ? 'Processing' : i >= 37 ? 'Dispatched' : statusesForOrders[i % 4]

    const itemCount = 2 + (i % 3)
    const items: LineItemBase[] = []
    for (let j = 0; j < itemCount; j++) {
      const prod = products[(i * 3 + j * 7) % products.length]
      const qty = 2 + ((i + j) % 6)
      const batch = batches.find((b) => b.productId === prod.id && b.qtyAvailable > 0 && b.expiryDate > BASE_TODAY)
      items.push(
        calculateLineItem(
          {
            id: `SOI-${i}-${j}`,
            product: prod,
            qty,
            discountPercent: (i + j) % 4 === 0 ? 5 : 0,
            batchId: batch?.id,
            batchNumber: batch?.batchNumber,
          },
          INITIAL_COMPANY_SETTINGS.stateCode,
          cust.stateCode
        )
      )
    }

    const totals = calculateDocumentTotals(items)
    const orderNumber = `SO-26-${1001 + i}`
    const orderId = `SO-${String(i + 1).padStart(3, '0')}`
    const hasInvoice = status === 'Invoiced' || status === 'Completed'
    const invId = hasInvoice ? `INV-${String(salesInvoices.length + 1).padStart(3, '0')}` : undefined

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
      stockReserved: status !== 'Draft' && status !== 'Cancelled',
      deliveryChallanNumber:
        status === 'Dispatched' || hasInvoice ? `DC-26-${1001 + i}` : undefined,
      dispatchDate: status === 'Dispatched' || hasInvoice ? addDaysISO(orderDate, 1) : undefined,
      invoiceId: invId,
      notes: 'Standard dental clinic dispatch with FEFO batch verification.',
    })

    if (hasInvoice && invId) {
      const invoiceDate = addDaysISO(orderDate, 1)
      const dueDate = addDaysISO(invoiceDate, cust.creditDays)
      const invNumber = `FDS/26-27/${1001 + salesInvoices.length}`

      // Determine payment scenario: paid, partial, unpaid, overdue
      let paidAmount = 0
      if (salesInvoices.length % 5 === 0 || salesInvoices.length % 5 === 1) {
        paidAmount = totals.grandTotal
      } else if (salesInvoices.length % 5 === 2) {
        paidAmount = Math.round(totals.grandTotal * 0.5)
      } else {
        paidAmount = 0
      }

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
        orderReference: orderNumber,
        dispatchReference: `DC-26-${1001 + i}`,
        salesperson: cust.salesperson || SALESPERSONS[i % SALESPERSONS.length],
        items,
        ...totals,
        paidAmount,
        status: invStatus,
      })
    }
  }

  // Add direct invoices until we reach exactly 60 sales invoices (with varied ageing buckets 0-30, 31-60, 61-90, 90+)
  const extraDayOffsets = [-105, -96, -80, -72, -64, -50, -45, -36, -22, -14, -8, -5, -3, -2, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  let extraIdx = 0
  while (salesInvoices.length < 60) {
    const cust = customers[(salesInvoices.length + 3) % customers.length]
    const dayOffset = extraDayOffsets[extraIdx % extraDayOffsets.length]
    extraIdx++
    const invoiceDate = addDaysISO(BASE_TODAY, dayOffset)
    const dueDate = addDaysISO(invoiceDate, cust.creditDays)
    const prodA = products[(salesInvoices.length * 5) % products.length]
    const prodB = products[(salesInvoices.length * 5 + 11) % products.length]
    const items = [
      calculateLineItem(
        { id: `EX-${salesInvoices.length}-1`, product: prodA, qty: 3 + (salesInvoices.length % 4), discountPercent: 5 },
        INITIAL_COMPANY_SETTINGS.stateCode,
        cust.stateCode
      ),
      calculateLineItem(
        { id: `EX-${salesInvoices.length}-2`, product: prodB, qty: 2 + (salesInvoices.length % 3), discountPercent: 0 },
        INITIAL_COMPANY_SETTINGS.stateCode,
        cust.stateCode
      ),
    ]
    const totals = calculateDocumentTotals(items)
    const invIdx = salesInvoices.length
    const isPaid = invIdx % 3 === 0
    const isPartial = !isPaid && invIdx % 4 === 1
    const paidAmount = isPaid ? totals.grandTotal : isPartial ? Math.round(totals.grandTotal * 0.4) : 0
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
      id: `INV-${String(invIdx + 1).padStart(3, '0')}`,
      invoiceNumber: `FDS/26-27/${1001 + invIdx}`,
      invoiceDate,
      dueDate,
      customerId: cust.id,
      placeOfSupply: cust.state,
      placeOfSupplyCode: cust.stateCode,
      paymentTerms: `Net ${cust.creditDays} Days`,
      salesperson: cust.salesperson || SALESPERSONS[invIdx % SALESPERSONS.length],
      items,
      ...totals,
      paidAmount,
      status: invStatus,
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
        remarks: 'On-account advance receipt for upcoming crown & aligner supply',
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

  // 30 Purchase Invoices + 15 Purchase Orders + 12 GRNs + 12 Supplier Payments
  const purchaseOrders: PurchaseOrder[] = []
  const grns: GoodsReceiptNote[] = []
  const purchaseInvoices: PurchaseInvoice[] = []
  const supplierPayments: SupplierPaymentEntry[] = []

  for (let p = 0; p < 30; p++) {
    const sup = suppliers[p % suppliers.length]
    const billDate = addDaysISO(BASE_TODAY, -Math.floor((29 - p) * 2.5))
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
    const isPaid = p < 18
    const isPartial = !isPaid && p < 23
    const paidAmount = isPaid ? totals.grandTotal : isPartial ? Math.round(totals.grandTotal * 0.5) : 0
    const dueDate = addDaysISO(billDate, 30)

    const pi: PurchaseInvoice = {
      id: `PINV-${String(p + 1).padStart(3, '0')}`,
      billNumber: `PB-26-${1001 + p}`,
      supplierInvoiceNumber: `SUP/${sup.code}/${4100 + p}`,
      billDate,
      dueDate,
      supplierId: sup.id,
      grnReference: p < 15 ? `GRN-26-${101 + p}` : undefined,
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
    }
    purchaseInvoices.push(pi)

    if (p < 15) {
      const poStatus: PurchaseOrder['status'] = p < 10 ? 'Received' : p < 13 ? 'Sent' : 'Draft'
      purchaseOrders.push({
        id: `PO-${String(p + 1).padStart(3, '0')}`,
        poNumber: `PO-26-${1001 + p}`,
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
          grnNumber: `GRN-26-${101 + p}`,
          grnDate: billDate,
          poId: `PO-${String(p + 1).padStart(3, '0')}`,
          poNumber: `PO-26-${1001 + p}`,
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
        voucherNumber: `PAY-26-${1001 + supplierPayments.length}`,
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

  // Sales Returns & Credit Notes (4)
  const salesReturns: SalesReturn[] = []
  const creditNotes: CreditNote[] = []
  for (let sr = 0; sr < 4; sr++) {
    const inv = salesInvoices[sr * 4]
    const retItem = inv.items[0]
    const returnQty = 1
    const taxable = round2(retItem.rate * returnQty * (1 - retItem.discountPercent / 100))
    const gst = round2((taxable * retItem.gstRate) / 100)
    const cnId = `CN-${String(sr + 1).padStart(3, '0')}`
    const cnNum = `CN-26-${1001 + sr}`
    const srId = `SR-${String(sr + 1).padStart(3, '0')}`

    salesReturns.push({
      id: srId,
      returnNumber: `SR-26-${1001 + sr}`,
      returnDate: addDaysISO(inv.invoiceDate, 3),
      originalInvoiceId: inv.id,
      originalInvoiceNumber: inv.invoiceNumber,
      customerId: inv.customerId,
      reason: sr % 2 === 0 ? 'Shade mismatch ordered by clinic' : 'Outer box transit damage',
      condition: sr % 2 === 0 ? 'Resalable' : 'Damaged',
      items: [
        {
          ...retItem,
          qty: returnQty,
          taxableAmount: taxable,
          cgstAmount: inv.igstTotal > 0 ? 0 : round2(gst / 2),
          sgstAmount: inv.igstTotal > 0 ? 0 : round2(gst / 2),
          igstAmount: inv.igstTotal > 0 ? gst : 0,
          totalAmount: round2(taxable + gst),
          resalable: sr % 2 === 0,
        },
      ],
      taxableAmount: taxable,
      gstTotal: gst,
      totalAmount: round2(taxable + gst),
      creditNoteId: cnId,
      creditNoteNumber: cnNum,
    })

    creditNotes.push({
      id: cnId,
      creditNoteNumber: cnNum,
      date: addDaysISO(inv.invoiceDate, 3),
      customerId: inv.customerId,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      salesReturnId: srId,
      reason: sr % 2 === 0 ? 'Sales Return - Shade Mismatch' : 'Sales Return - Damaged Packaging',
      taxableAmount: taxable,
      cgstTotal: inv.igstTotal > 0 ? 0 : round2(gst / 2),
      sgstTotal: inv.igstTotal > 0 ? 0 : round2(gst / 2),
      igstTotal: inv.igstTotal > 0 ? gst : 0,
      totalAmount: round2(taxable + gst),
      adjustedAmount: round2(taxable + gst),
      status: 'Adjusted',
    })
  }

  // Purchase Returns (2)
  const purchaseReturns: PurchaseReturn[] = purchaseInvoices.slice(0, 2).map((pi, idx) => {
    const it = pi.items[0]
    const qty = 2
    const taxable = round2(it.rate * qty)
    const gst = round2((taxable * it.gstRate) / 100)
    return {
      id: `PR-${String(idx + 1).padStart(3, '0')}`,
      debitNoteNumber: `DN-26-${1001 + idx}`,
      date: addDaysISO(pi.billDate, 2),
      purchaseInvoiceId: pi.id,
      supplierInvoiceNumber: pi.supplierInvoiceNumber,
      supplierId: pi.supplierId,
      reason: 'Short shelf life batch rejected at QC',
      items: [{ ...it, qty, taxableAmount: taxable, totalAmount: round2(taxable + gst) }],
      taxableAmount: taxable,
      gstTotal: gst,
      totalAmount: round2(taxable + gst),
    }
  })

  // Stock Ledger Entries (Initial Opening + Recent Movements)
  const stockLedger: StockLedgerEntry[] = []
  products.slice(0, 25).forEach((prod, idx) => {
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
      runningBalance: openQty,
      unitCost: prod.purchasePrice,
      remarks: 'FY 2026-27 Opening Stock Balance',
    })
    stockLedger.push({
      id: `SL-DSP-${idx}`,
      date: addDaysISO(BASE_TODAY, -(idx % 20) - 1),
      productId: prod.id,
      warehouseId: prod.defaultWarehouseId,
      type: 'Sales Dispatch',
      referenceNumber: `DC-26-${1001 + idx}`,
      qtyIn: 0,
      qtyOut: 8,
      runningBalance: prod.currentStock,
      unitCost: prod.purchasePrice,
      remarks: 'Dispatched against confirmed clinic order',
    })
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
      remarks: 'Aligner foil stock allocation for Nagpur hub',
    },
  ]

  const priceLists: PriceList[] = [
    {
      id: 'PL-01',
      name: 'Standard Clinic MRP Rate Card',
      customerSegment: 'Dental Clinic',
      discountPercent: 0,
      effectiveFrom: '2026-04-01',
      status: 'Active',
      description: 'Default list rate for independent clinics and dentists.',
    },
    {
      id: 'PL-02',
      name: 'Hospital & Institutional Tier (8% Off)',
      customerSegment: 'Hospital',
      discountPercent: 8,
      effectiveFrom: '2026-04-01',
      status: 'Active',
      description: 'Volume contract pricing for multi-chair dental hospitals.',
    },
    {
      id: 'PL-03',
      name: 'Authorized Dealer & Distributor Tier (15% Off)',
      customerSegment: 'Distributor',
      discountPercent: 15,
      effectiveFrom: '2026-04-01',
      status: 'Active',
      description: 'B2B wholesale margin tier for Maharashtra & regional distributors.',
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

  const users: AppUser[] = [
    {
      id: 'USR-01',
      name: 'Rajiv Sharma',
      email: 'rajiv.sharma@frednadental.demo',
      role: 'Managing Director',
      department: 'Executive Management',
      status: 'Active',
      permissions: ['All Modules', 'Financial Reports', 'Approve Discounts', 'Reset Demo'],
    },
    {
      id: 'USR-02',
      name: 'Meera Joshi',
      email: 'meera.joshi@frednadental.demo',
      role: 'Accounts Manager',
      department: 'Finance & GST',
      status: 'Active',
      permissions: ['Accounts', 'GST Invoices', 'Tally Export', 'Receipts & Payments'],
    },
    {
      id: 'USR-03',
      name: 'Rohan Deshpande',
      email: 'rohan.d@frednadental.demo',
      role: 'Sales Executive',
      department: 'Maharashtra B2B Sales',
      status: 'Active',
      permissions: ['Quotations', 'Sales Orders', 'Customers', 'View Stock'],
    },
    {
      id: 'USR-04',
      name: 'Rajesh Kulkarni',
      email: 'rajesh.k@frednadental.demo',
      role: 'Warehouse Manager',
      department: 'Inventory & Dispatch',
      status: 'Active',
      permissions: ['GRN', 'Batch & Expiry', 'Dispatch', 'Stock Transfer'],
    },
  ]

  const notifications: AppNotification[] = [
    {
      id: 'NOTIF-1',
      title: 'Expired & Near-Expiry Batches Detected',
      message: '2 batches have expired and 6 batches expire within 90 days. FEFO dispatch lock is active.',
      severity: 'warning',
      timestamp: '10 mins ago',
      read: false,
      route: '/inventory/batches',
    },
    {
      id: 'NOTIF-2',
      title: 'Low Stock Alert on 10 Dental SKUs',
      message: 'Pediatric Anterior Crowns, Vita Shade Guide & Septanest Cartridges are below reorder level.',
      severity: 'danger',
      timestamp: '35 mins ago',
      read: false,
      route: '/inventory/stock',
    },
    {
      id: 'NOTIF-3',
      title: 'Overdue Customer Invoices',
      message: 'Multiple B2B clinic invoices have crossed credit days. Review Ageing Summary.',
      severity: 'danger',
      timestamp: '2 hours ago',
      read: false,
      route: '/accounts/receivables',
    },
    {
      id: 'NOTIF-4',
      title: 'Demo Environment Ready',
      message: 'Loaded 85 products, 50 orders, 60 invoices & 40 receipts in local demo store.',
      severity: 'success',
      timestamp: 'Today',
      read: true,
      route: '/settings/company',
    },
  ]

  return {
    products,
    customers,
    suppliers,
    warehouses: INITIAL_WAREHOUSES,
    batches,
    stockLedger: stockLedger.sort((a, b) => b.date.localeCompare(a.date)),
    salesOrders: salesOrders.sort((a, b) => b.orderDate.localeCompare(a.orderDate)),
    quotations,
    salesInvoices: salesInvoices.sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate)),
    salesReturns,
    creditNotes,
    purchaseOrders,
    grns,
    purchaseInvoices: purchaseInvoices.sort((a, b) => b.billDate.localeCompare(a.billDate)),
    purchaseReturns,
    receipts: receipts.sort((a, b) => b.date.localeCompare(a.date)),
    supplierPayments,
    stockAdjustments,
    stockTransfers,
    priceLists,
    expenses,
    companySettings: INITIAL_COMPANY_SETTINGS,
    users,
    notifications,
  }
}
