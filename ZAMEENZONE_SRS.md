ZAMEENZONE  /  SOFTWARE REQUIREMENTS SPECIFICATION  /  V1.0

ZAMEENZONE

Software Requirements Specification

Pakistan Real Estate Marketplace and Property Management Platform

Connecting People, Properties and Opportunities

Version 1.0 • Proposed development baseline • December 2026

Prepared for management, investors, architects, developers, security engineers, QA and operations teams.

| Item | Specification |
| --- | --- |
| Market | Pakistan, with international expansion |
| Platforms | Web, Android, iOS |
| Languages | English and Urdu |
| Currency | PKR, future multicurrency |
| Architecture | Cloud-native, API-first, modular |
| Standard | ISO/IEC/IEEE 29148:2018 (general structure) |

# Contents

Update the table of contents in Microsoft Word using References > Update Table.

# 1. Introduction

Purpose: define technical, functional, operational, security and business requirements for an independent digital marketplace for buying, selling, renting, leasing, marketing, managing and analyzing residential, commercial, industrial and agricultural properties across Pakistan. Zameen.com (https://www.zameen.com/) is a competitive benchmark, not a source of proprietary code, branding or data.

Objectives: nationwide discovery, digitized advertising, buyer/seller connectivity, fraud reduction, agent and property verification, investment analytics, plot maps, overseas customer services, sustainable revenue, international scalability and AI-assisted valuation.

| Item | Specification |
| --- | --- |
| SRS | Software Requirements Specification |
| GIS | Geographic Information System |
| CRM | Customer Relationship Management |
| CMS | Content Management System |
| KYC / KYB | Know Your Customer / Business |
| AML / CFT | Anti-Money Laundering / Countering Financing of Terrorism |
| DNFBP | Designated Non-Financial Business and Profession |
| RBAC / ABAC | Role / Attribute Based Access Control |
| MFA / OTP | Multi-Factor Authentication / One-Time Password |
| API / AVM | Application Programming Interface / Automated Valuation Model |
| PLRA / FBR / NADRA | Punjab Land Records Authority / Federal Board of Revenue / National Database and Registration Authority |
| NOC / SSO | No Objection Certificate / Single Sign-On |
| CDN / SEO | Content Delivery Network / Search Engine Optimization |
| RPO / RTO | Recovery Point / Recovery Time Objective |

| Item | Specification |
| --- | --- |
| ISO/IEC/IEEE 29148:2018 | Requirements engineering |
| ISO/IEC 25010 | Product quality |
| ISO/IEC 27001 / 27701 | Security / privacy management |
| ISO 22301 | Continuity |
| OWASP ASVS / API Top 10 / MASVS | Web, API and mobile security |
| WCAG 2.2 AA | Accessibility |
| OpenAPI 3.1 | API documentation |
| PCI DSS | Card security where applicable |
| NIST SSDF | Secure development |

# 2. Overall system description

Multi-sided marketplace connecting owners, buyers, tenants, agents, developers, societies, investors and service providers.

Figure 1. Real estate ecosystem

| Requirement ID | Functional requirement |
| --- | --- |
| SYS-001 | The system shall provide a public website. |
| SYS-002 | The system shall provide Android application. |
| SYS-003 | The system shall provide iOS application. |
| SYS-004 | The system shall provide customer portal. |
| SYS-005 | The system shall provide agent portal. |
| SYS-006 | The system shall provide developer portal. |
| SYS-007 | The system shall provide housing society portal. |
| SYS-008 | The system shall provide administration portal. |
| SYS-009 | The system shall provide verification portal. |
| SYS-010 | The system shall provide finance portal. |
| SYS-011 | The system shall provide CRM. |
| SYS-012 | The system shall provide CMS. |
| SYS-013 | The system shall provide GIS platform. |
| SYS-014 | The system shall provide AI platform. |
| SYS-015 | The system shall provide analytics platform. |
| SYS-016 | The system shall provide partner portal. |
| SYS-017 | The system shall provide support portal. |
| SYS-018 | The system shall provide security operations portal. |

# 3. Stakeholders and user classes

| Item | Specification |
| --- | --- |
| Guest | Browse public listings |
| Registered customer | Save properties and enquiries |
| Buyer / seller | Purchase / advertise |
| Tenant / landlord | Rent / manage rentals |
| Agent / agency owner | Manage listings, clients, branches and staff |
| Developer / society representative | Manage projects and authorized society data |
| Investor / overseas customer | Analyze and remotely explore opportunities |
| Valuer / inspector / legal advisor | Valuation, inspection and legal review |
| Verification officer / moderator | Review evidence and listings |
| Finance / support / marketing officer | Billing, complaints and campaigns |
| Compliance / security administrator | Regulatory and security oversight |
| System / super administrator | Authorized platform configuration |
| Auditor | Review audit trails |

| Item | Specification |
| --- | --- |
| Level 0 | Anonymous |
| Level 1 | Registered |
| Level 2 | Email and mobile verified |
| Level 3 | Identity verified |
| Level 4 | Business verified |
| Level 5 | Privileged staff |

# 4. Functional requirements

P0 = launch mandatory; P1 = mature operations; P2 = advanced expansion. Priorities not explicitly assigned require stakeholder approval.

## 4.1 Authentication

| Requirement ID | Functional requirement |
| --- | --- |
| FR-AUTH-001 | The system shall allow email or mobile registration (P0). |
| FR-AUTH-002 | The system shall verify mobile using OTP (P0). |
| FR-AUTH-003 | The system shall verify email (P0). |
| FR-AUTH-004 | The system shall provide secure login and logout (P0). |
| FR-AUTH-005 | The system shall provide password recovery (P0). |
| FR-AUTH-006 | The system shall support MFA (P0). |
| FR-AUTH-007 | The system shall require MFA for privileged accounts (P0). |
| FR-AUTH-008 | The system shall support approved social login (P1). |
| FR-AUTH-009 | The system shall detect suspicious login (P0). |
| FR-AUTH-010 | The system shall allow session termination (P0). |
| FR-AUTH-011 | The system shall display login history (P1). |
| FR-AUTH-012 | The system shall support account recovery (P0). |
| FR-AUTH-013 | The system shall support suspension and deletion requests (P0). |
| FR-AUTH-014 | The system shall support passkeys (P1). |
| FR-AUTH-015 | The system shall support multiple authorized roles (P0). |

## 4.2 Profiles

| Requirement ID | Functional requirement |
| --- | --- |
| FR-USR-001 | The system shall create and update profiles. |
| FR-USR-002 | The system shall upload profile photographs. |
| FR-USR-003 | The system shall configure notifications. |
| FR-USR-004 | The system shall manage contact information. |
| FR-USR-005 | The system shall manage preferred cities and locations. |
| FR-USR-006 | The system shall configure currency and language. |
| FR-USR-007 | The system shall manage privacy settings. |
| FR-USR-008 | The system shall download eligible personal data. |
| FR-USR-009 | The system shall manage blocked users. |
| FR-USR-010 | The system shall display verification status. |

## 4.3 Categories

| Item | Specification |
| --- | --- |
| Residential | Houses, flats, apartments, penthouses, portions, farmhouses, rooms |
| Commercial | Offices, shops, plazas, showrooms, floors and buildings |
| Land | Residential, commercial, agricultural and industrial plots |
| Industrial | Factories, warehouses, manufacturing units and estates |
| Special purpose | Hotels, hospitals, educational buildings, hostels and guesthouses |
| Transaction types | Sale, rent, lease, new projects, installments, short-term rental, wanted, exchange, authorized auction, plot files |

## 4.4 Listings

| Requirement ID | Functional requirement |
| --- | --- |
| FR-LST-001 | The system shall allow authorized listing creation (P0). |
| FR-LST-002 | The system shall select category and purpose (P0). |
| FR-LST-003 | The system shall define price and size (P0). |
| FR-LST-004 | The system shall enter descriptions (P0). |
| FR-LST-005 | The system shall upload photos (P0). |
| FR-LST-006 | The system shall upload videos (P1). |
| FR-LST-007 | The system shall upload floor plans (P1). |
| FR-LST-008 | The system shall provide geographic locations (P0). |
| FR-LST-009 | The system shall specify amenities (P0). |
| FR-LST-010 | The system shall save drafts (P0). |
| FR-LST-011 | The system shall edit authorized listings (P0). |
| FR-LST-012 | The system shall submit for moderation (P0). |
| FR-LST-013 | The system shall mark sold or rented (P0). |
| FR-LST-014 | The system shall renew expired listings (P0). |
| FR-LST-015 | The system shall archive listings (P0). |
| FR-LST-016 | The system shall detect suspected duplicates (P0). |
| FR-LST-017 | The system shall maintain revision history (P0). |
| FR-LST-018 | The system shall maintain price history (P1). |
| FR-LST-019 | The system shall purchase promotions (P1). |
| FR-LST-020 | The system shall support agency bulk uploads (P1). |
| FR-LST-021 | The system shall support virtual tours (P2). |
| FR-LST-022 | The system shall schedule publication (P1). |
| FR-LST-023 | The system shall expire outdated listings (P0). |
| FR-LST-024 | The system shall notify before expiry (P0). |
| FR-LST-025 | The system shall support ownership disputes (P0). |
| FR-LST-026 | The system shall support authorized transfers (P1). |
| FR-LST-027 | The system shall declare relationship to property (P0). |
| FR-LST-028 | The system shall periodically reconfirm availability (P0). |

## 4.5 Listing attributes

| Item | Specification |
| --- | --- |
| Identification | Property ID, listing ID, reference |
| Classification | Category, subtype, purpose |
| Basic | Title, description, condition, construction year |
| Price | Amount, currency, negotiability, rent frequency |
| Dimensions | Area, unit, covered area, frontage |
| Location | Province, district, city, society, phase, block, street |
| GIS | Coordinates and boundaries |
| Residential | Bedrooms, bathrooms, kitchens, floors |
| Utilities | Electricity, gas, water, sewerage |
| Facilities | Parking, elevators, security, internet |
| Legal | Ownership type, approvals, document references |
| Possession | Status and expected date |
| Media | Photos, videos, floor plans, virtual tours |
| Contact | Owner or authorized agent |
| Verification | Identity and property status |
| Publication | Creation, publication, expiry |
| Analytics | Views, enquiries, saves, conversions |

Restrict private contact details, exact residential addresses and sensitive documentation.

## 4.6 Listing lifecycle

Figure 2. Listing lifecycle

## 4.7 Search

| Requirement ID | Functional requirement |
| --- | --- |
| FR-SRC-001 | The system shall search by city and location. |
| FR-SRC-002 | The system shall search by category. |
| FR-SRC-003 | The system shall filter by price range. |
| FR-SRC-004 | The system shall filter by area range. |
| FR-SRC-005 | The system shall filter by bedrooms and bathrooms. |
| FR-SRC-006 | The system shall filter by condition. |
| FR-SRC-007 | The system shall filter by age. |
| FR-SRC-008 | The system shall filter by verification. |
| FR-SRC-009 | The system shall filter by owner or agent. |
| FR-SRC-010 | The system shall filter by amenities. |
| FR-SRC-011 | The system shall sort by price, relevance and date. |
| FR-SRC-012 | The system shall search on map. |
| FR-SRC-013 | The system shall search by radius. |
| FR-SRC-014 | The system shall search by society, phase and block. |
| FR-SRC-015 | The system shall support natural language. |
| FR-SRC-016 | The system shall support spelling correction and synonyms. |
| FR-SRC-017 | The system shall support Urdu and Roman Urdu. |
| FR-SRC-018 | The system shall save searches. |
| FR-SRC-019 | The system shall display similar properties. |
| FR-SRC-020 | The system shall notify on matches. |
| FR-SRC-021 | The system shall compare properties. |
| FR-SRC-022 | The system shall label sponsored results. |

| Item | Specification |
| --- | --- |
| Search prototype | Buy / Rent / Projects |
| Inputs | City, property type, maximum price |
| Example | Buy, House, Lahore, PKR 25,000,000 |

# 5. Geographic Information System

| Requirement ID | Functional requirement |
| --- | --- |
| FR-GIS-001 | The system shall display interactive property maps. |
| FR-GIS-002 | The system shall support satellite and conventional layers. |
| FR-GIS-003 | The system shall support zoom and navigation. |
| FR-GIS-004 | The system shall cluster properties. |
| FR-GIS-005 | The system shall search by radius. |
| FR-GIS-006 | The system shall search by polygon. |
| FR-GIS-007 | The system shall display society boundaries. |
| FR-GIS-008 | The system shall display phases, sectors and blocks. |
| FR-GIS-009 | The system shall display approved plot boundaries where available. |
| FR-GIS-010 | The system shall display nearby schools and healthcare. |
| FR-GIS-011 | The system shall display roads and public facilities. |
| FR-GIS-012 | The system shall display price heatmaps. |
| FR-GIS-013 | The system shall support authorized GIS uploads. |
| FR-GIS-014 | The system shall version geographic data. |
| FR-GIS-015 | The system shall import GeoJSON, KML and shapefiles. |
| FR-GIS-016 | The system shall record sources and accuracy. |

Location hierarchy: Pakistan > province/territory > division/district > tehsil/city > society/locality > phase/sector > block > street > plot/building/unit. Support rural and urban structures.

| Requirement ID | Functional requirement |
| --- | --- |
| FR-PLT-001 | The system shall search by society and plot number. |
| FR-PLT-002 | The system shall display plot boundaries. |
| FR-PLT-003 | The system shall identify residential and commercial plots. |
| FR-PLT-004 | The system shall display area and dimensions. |
| FR-PLT-005 | The system shall display advertised availability. |
| FR-PLT-006 | The system shall link plots to listings. |
| FR-PLT-007 | The system shall allow agent plot collections. |
| FR-PLT-008 | The system shall support authorized corrections. |
| FR-PLT-009 | The system shall distinguish approved and proposed layouts. |
| FR-PLT-010 | The system shall display source, version and update date. |
| FR-PLT-011 | The system shall georeference approved master plans. |
| FR-PLT-012 | The system shall detect overlapping or invalid geometry. |

Maps are not legal ownership certification.

# 6. Buyer and tenant management

| Requirement ID | Functional requirement |
| --- | --- |
| FR-BUY-001 | The system shall save favorites. |
| FR-BUY-002 | The system shall create collections. |
| FR-BUY-003 | The system shall compare properties. |
| FR-BUY-004 | The system shall contact authorized sellers. |
| FR-BUY-005 | The system shall submit enquiries. |
| FR-BUY-006 | The system shall request inspections. |
| FR-BUY-007 | The system shall schedule visits. |
| FR-BUY-008 | The system shall submit non-binding offers. |
| FR-BUY-009 | The system shall track offers. |
| FR-BUY-010 | The system shall receive price alerts. |
| FR-BUY-011 | The system shall request verification. |
| FR-BUY-012 | The system shall report misleading ads. |
| FR-BUY-013 | The system shall submit wanted ads. |
| FR-BUY-014 | The system shall submit rental applications. |
| FR-BUY-015 | The system shall communicate securely with landlords. |

Figure 3. Buyer journey

# 7. Seller and landlord management

| Requirement ID | Functional requirement |
| --- | --- |
| FR-SEL-001 | The system shall create advertisements. |
| FR-SEL-002 | The system shall manage availability. |
| FR-SEL-003 | The system shall respond to enquiries. |
| FR-SEL-004 | The system shall accept or reject visits. |
| FR-SEL-005 | The system shall respond to offers. |
| FR-SEL-006 | The system shall view performance. |
| FR-SEL-007 | The system shall appoint agents. |
| FR-SEL-008 | The system shall upload ownership evidence securely. |
| FR-SEL-009 | The system shall manage rental applications. |
| FR-SEL-010 | The system shall manage multiple properties. |
| FR-SEL-011 | The system shall request professional valuations. |
| FR-SEL-012 | The system shall purchase marketing. |

# 8. Agent and agency portal

| Requirement ID | Functional requirement |
| --- | --- |
| FR-AGT-001 | The system shall register agents and agencies. |
| FR-AGT-002 | The system shall verify agent identity. |
| FR-AGT-003 | The system shall verify business. |
| FR-AGT-004 | The system shall record applicable FBR and DNFBP credentials. |
| FR-AGT-005 | The system shall create public profiles. |
| FR-AGT-006 | The system shall display approved badges. |
| FR-AGT-007 | The system shall manage branches. |
| FR-AGT-008 | The system shall create employee accounts. |
| FR-AGT-009 | The system shall assign permissions. |
| FR-AGT-010 | The system shall assign properties. |
| FR-AGT-011 | The system shall manage buyer and seller records. |
| FR-AGT-012 | The system shall manage leads and follow-ups. |
| FR-AGT-013 | The system shall manage appointments. |
| FR-AGT-014 | The system shall record commissions. |
| FR-AGT-015 | The system shall generate reports. |
| FR-AGT-016 | The system shall manage subscriptions. |
| FR-AGT-017 | The system shall export authorized portfolios. |
| FR-AGT-018 | The system shall manage reviews. |
| FR-AGT-019 | The system shall generate brochures. |
| FR-AGT-020 | The system shall reassign leads with authorization. |

| Item | Specification |
| --- | --- |
| Illustrative dashboard | 248 active listings, 185 enquiries, 42 visits, 19 completed deals |
| Monthly enquiries Jan–Jun | 72, 95, 110, 150, 165, 185 |
| Pipeline | 185 new, 120 qualified, 42 visits, 27 offers, 19 completed |

# 9. Developer and project management

| Requirement ID | Functional requirement |
| --- | --- |
| FR-DEV-001 | The system shall register and verify developers. |
| FR-DEV-002 | The system shall create project profiles. |
| FR-DEV-003 | The system shall publish descriptions. |
| FR-DEV-004 | The system shall upload approved master plans. |
| FR-DEV-005 | The system shall manage phases. |
| FR-DEV-006 | The system shall manage buildings floors and units. |
| FR-DEV-007 | The system shall manage inventory. |
| FR-DEV-008 | The system shall define pricing. |
| FR-DEV-009 | The system shall configure installments. |
| FR-DEV-010 | The system shall publish construction progress. |
| FR-DEV-011 | The system shall record NOC and approvals. |
| FR-DEV-012 | The system shall manage enquiries. |
| FR-DEV-013 | The system shall allocate leads. |
| FR-DEV-014 | The system shall manage authorized reservations. |
| FR-DEV-015 | The system shall track payment schedules. |
| FR-DEV-016 | The system shall generate reports. |
| FR-DEV-017 | The system shall organize exhibitions. |
| FR-DEV-018 | The system shall publish possession dates. |
| FR-DEV-019 | The system shall manage campaigns. |
| FR-DEV-020 | The system shall notify material changes. |

Figure 4. Inventory hierarchy

Unit states: available, reserved, sold, unavailable. Prevent concurrent exclusive reservations.

# 10. Housing society management

| Requirement ID | Functional requirement |
| --- | --- |
| FR-SOC-001 | The system shall register authorized representatives. |
| FR-SOC-002 | The system shall create profiles. |
| FR-SOC-003 | The system shall publish contacts. |
| FR-SOC-004 | The system shall maintain phases sectors and blocks. |
| FR-SOC-005 | The system shall publish authorized maps. |
| FR-SOC-006 | The system shall record approvals and authorities. |
| FR-SOC-007 | The system shall publish development progress. |
| FR-SOC-008 | The system shall publish amenities. |
| FR-SOC-009 | The system shall record transfer procedures. |
| FR-SOC-010 | The system shall publish charges. |
| FR-SOC-011 | The system shall manage notices. |
| FR-SOC-012 | The system shall publish possession information. |
| FR-SOC-013 | The system shall support authorized plot verification. |
| FR-SOC-014 | The system shall maintain map and approval history. |

# 11. Identity and property verification

| Requirement ID | Functional requirement |
| --- | --- |
| FR-VER-001 | The system shall support secure CNIC NICOP and passport submission. |
| FR-VER-002 | The system shall mask identification numbers. |
| FR-VER-003 | The system shall support authorized identity integrations. |
| FR-VER-004 | The system shall upload ownership evidence securely. |
| FR-VER-005 | The system shall support Fard and Registry. |
| FR-VER-006 | The system shall support mutation and allotment documents. |
| FR-VER-007 | The system shall support possession and transfer letters. |
| FR-VER-008 | The system shall support NOC and project approvals. |
| FR-VER-009 | The system shall assign cases. |
| FR-VER-010 | The system shall support multistage approval. |
| FR-VER-011 | The system shall record evidence and observations. |
| FR-VER-012 | The system shall maintain expiry. |
| FR-VER-013 | The system shall revoke invalid verification. |
| FR-VER-014 | The system shall support appeals. |
| FR-VER-015 | The system shall maintain audit trails. |
| FR-VER-016 | The system shall detect tampering. |
| FR-VER-017 | The system shall support OCR. |
| FR-VER-018 | The system shall restrict data access. |
| FR-VER-019 | The system shall record unresolved disputes. |
| FR-VER-020 | The system shall support confidential fraud reports. |

| Item | Specification |
| --- | --- |
| Mobile / email verified | Contact authenticated |
| Identity verified | Approved identity process |
| Agent / business verified | Credentials reviewed |
| Document reviewed | Evidence examined |
| Location verified | Location checked |
| Physically inspected | Authorized visit |
| Authority confirmed | Specific information confirmed by authorized source |

Figure 5. Verification workflow

Potential integrations: provincial Boards of Revenue, PLRA (https://punjab-zameen.gov.pk/), NADRA, FBR, SECP and development authorities. API access requires authorization and agreements; use documented manual workflows otherwise.

# 12. Communication and messaging

| Requirement ID | Functional requirement |
| --- | --- |
| FR-COM-001 | The system shall provide secure messaging. |
| FR-COM-002 | The system shall support property conversations. |
| FR-COM-003 | The system shall support approved attachments. |
| FR-COM-004 | The system shall send email. |
| FR-COM-005 | The system shall send SMS. |
| FR-COM-006 | The system shall send push notifications. |
| FR-COM-007 | The system shall support authorized WhatsApp Business. |
| FR-COM-008 | The system shall show unread messages. |
| FR-COM-009 | The system shall maintain history. |
| FR-COM-010 | The system shall block abusive accounts. |
| FR-COM-011 | The system shall report messages. |
| FR-COM-012 | The system shall detect spam. |
| FR-COM-013 | The system shall mask contacts where feasible. |
| FR-COM-014 | The system shall manage consent and preferences. |
| FR-COM-015 | The system shall acknowledge enquiries. |

# 13. Appointments and visits

| Requirement ID | Functional requirement |
| --- | --- |
| FR-APT-001 | The system shall schedule visits. |
| FR-APT-002 | The system shall configure availability. |
| FR-APT-003 | The system shall confirm or reject requests. |
| FR-APT-004 | The system shall reschedule. |
| FR-APT-005 | The system shall cancel. |
| FR-APT-006 | The system shall send reminders. |
| FR-APT-007 | The system shall record completed visits. |
| FR-APT-008 | The system shall collect feedback. |
| FR-APT-009 | The system shall support virtual viewings. |
| FR-APT-010 | The system shall integrate calendars with consent. |

# 14. CRM

| Requirement ID | Functional requirement |
| --- | --- |
| FR-CRM-001 | The system shall create customer and prospect records. |
| FR-CRM-002 | The system shall capture leads. |
| FR-CRM-003 | The system shall assign leads by rules. |
| FR-CRM-004 | The system shall classify leads. |
| FR-CRM-005 | The system shall maintain communication history. |
| FR-CRM-006 | The system shall schedule follow-ups. |
| FR-CRM-007 | The system shall maintain sales pipelines. |
| FR-CRM-008 | The system shall track offers and negotiations. |
| FR-CRM-009 | The system shall record outcomes. |
| FR-CRM-010 | The system shall report conversion. |
| FR-CRM-011 | The system shall identify duplicate customers. |
| FR-CRM-012 | The system shall support authorized imports. |
| FR-CRM-013 | The system shall score leads. |
| FR-CRM-014 | The system shall record lost reasons. |
| FR-CRM-015 | The system shall manage assignments and targets. |

Figure 6. Lead lifecycle

Enforce strict organizational data isolation.

# 15. Payments and billing

| Requirement ID | Functional requirement |
| --- | --- |
| FR-PAY-001 | The system shall process subscriptions. |
| FR-PAY-002 | The system shall process promotions. |
| FR-PAY-003 | The system shall process verification fees. |
| FR-PAY-004 | The system shall generate unique invoices. |
| FR-PAY-005 | The system shall generate receipts. |
| FR-PAY-006 | The system shall validate signed callbacks. |
| FR-PAY-007 | The system shall prevent duplicate processing. |
| FR-PAY-008 | The system shall support authorized refunds. |
| FR-PAY-009 | The system shall reconcile settlements. |
| FR-PAY-010 | The system shall maintain audit trails. |
| FR-PAY-011 | The system shall calculate configurable taxes. |
| FR-PAY-012 | The system shall support recurring billing. |
| FR-PAY-013 | The system shall notify failures. |
| FR-PAY-014 | The system shall support coupons. |
| FR-PAY-015 | The system shall report revenue. |
| FR-PAY-016 | The system shall cancel subscriptions. |
| FR-PAY-017 | The system shall manage disputes and chargebacks. |
| FR-PAY-018 | The system shall enforce approval controls. |

Approved gateways may support bank transfers, cards, JazzCash, Easypaisa, Raast and international payments subject to merchant approval. Property funds, deposits, wallets and escrow excluded from initial release pending regulated arrangements.

# 16. Revenue and monetization

| Item | Specification |
| --- | --- |
| Premium / featured listings | Enhanced visibility and sponsored placements |
| Agent / developer subscriptions | Professional packages |
| Verification / inspection | Service fees |
| Advertising / lead generation | Authorized campaigns and qualified leads |
| Valuation / market intelligence | Reports and subscriptions |
| Photography / virtual tours | Media services |
| Referrals | Approved providers |
| CRM / API | Software and data subscriptions |
| Franchise | Potential regional operations |

| Feature | Free | Professional | Agency | Enterprise |
| --- | --- | --- | --- | --- |
| Listings | Limited | Extended | Higher quota | Contract |
| Profile | Yes | Yes | Yes | Yes |
| Promotion credits | No | Limited | Included | Configurable |
| CRM | No | Basic | Advanced | Advanced |
| Employees | No | Limited | Yes | Yes |
| Branches | No | No | Yes | Yes |
| Analytics | Basic | Standard | Advanced | Advanced |
| Bulk upload | No | Limited | Yes | Yes |
| API | No | No | Optional | Yes |
| Support | No | Standard | Priority | Dedicated |

Prices, quotas and entitlements configurable without code changes.

# 17. AI and machine learning

| Item | Specification |
| --- | --- |
| AI-01 | Automated valuation |
| AI-02 | Rental estimation |
| AI-03 | Recommendations |
| AI-04 | Fraud detection |
| AI-05 | Duplicate detection |
| AI-06 | Natural-language search |
| AI-07 | AI assistant |
| AI-08 | Description generation |
| AI-09 | Image classification |
| AI-10 | Investment analytics |
| AI-11 | Document analysis |
| AI-12 | Lead scoring |
| AI-13 | Demand forecasting |
| AI-14 | Anomaly detection |

Figure 7. Automated valuation model

Illustrative estimate PKR 2.45 crore, range 2.2–2.7 crore. Distinguish asking prices from verified completed transactions.

| Requirement ID | Functional requirement |
| --- | --- |
| FR-AI-001 | The system shall display uncertainty ranges. |
| FR-AI-002 | The system shall identify model version and date. |
| FR-AI-003 | The system shall explain valuation factors. |
| FR-AI-004 | The system shall detect insufficient or stale data. |
| FR-AI-005 | The system shall allow human review. |
| FR-AI-006 | The system shall monitor accuracy and drift. |
| FR-AI-007 | The system shall maintain training provenance. |
| FR-AI-008 | The system shall protect personal data. |
| FR-AI-009 | The system shall prevent unauthorized document access. |
| FR-AI-010 | The system shall manage prompt injection and adversarial risks. |
| FR-AI-011 | The system shall label AI estimates. |
| FR-AI-012 | The system shall support rollback. |
| FR-AI-013 | The system shall allow error reports. |
| FR-AI-014 | The system shall prevent independent official verification by AI. |

# 18. Market analytics

| Requirement ID | Functional requirement |
| --- | --- |
| FR-ANA-001 | The system shall calculate asking price indices. |
| FR-ANA-002 | The system shall analyze city and locality prices. |
| FR-ANA-003 | The system shall analyze categories. |
| FR-ANA-004 | The system shall calculate price per area. |
| FR-ANA-005 | The system shall analyze rental trends. |
| FR-ANA-006 | The system shall estimate rental yield. |
| FR-ANA-007 | The system shall identify popular locations. |
| FR-ANA-008 | The system shall analyze supply and demand. |
| FR-ANA-009 | The system shall display historical trends. |
| FR-ANA-010 | The system shall generate heatmaps. |
| FR-ANA-011 | The system shall download reports. |
| FR-ANA-012 | The system shall compare investments. |
| FR-ANA-013 | The system shall identify sources and sample sizes. |
| FR-ANA-014 | The system shall suppress unreliable statistics. |
| FR-ANA-015 | The system shall publish methodologies. |

| Year | Lahore | Islamabad | Karachi | Sahiwal |
| --- | --- | --- | --- | --- |
| 2021 | 100 | 100 | 100 | 100 |
| 2022 | 120 | 125 | 112 | 108 |
| 2023 | 135 | 145 | 125 | 119 |
| 2024 | 148 | 160 | 135 | 130 |
| 2025 | 162 | 175 | 148 | 144 |
| 2026 | 180 | 190 | 163 | 158 |

Illustrative index data only, not actual market data.

# 19. Property calculators

| Requirement ID | Functional requirement |
| --- | --- |
| FR-CAL-001 | The system shall convert area units. |
| FR-CAL-002 | The system shall estimate construction cost. |
| FR-CAL-003 | The system shall calculate home financing. |
| FR-CAL-004 | The system shall calculate installments. |
| FR-CAL-005 | The system shall calculate rental yield. |
| FR-CAL-006 | The system shall calculate ROI. |
| FR-CAL-007 | The system shall estimate property tax. |
| FR-CAL-008 | The system shall estimate transfer costs. |
| FR-CAL-009 | The system shall calculate agent commission. |
| FR-CAL-010 | The system shall estimate capital gains. |
| FR-CAL-011 | The system shall calculate affordability. |
| FR-CAL-012 | The system shall calculate price per square foot. |

Support square feet, square yards, square meters, marla, kanal, acre and hectare. Configure local marla standards (225, 250, 272.25 square feet); 20 marla per kanal under the selected convention. 1 acre = 43,560 square feet; 1 square foot = 0.09290304 square meters. Example: 5 marla at 225 = 1,125 square feet.

Fixed-rate financing: M = P × r × (1+r)^n / ((1+r)^n − 1), where P is principal, r monthly rate and n monthly payments. At zero rate M=P/n. Example: PKR 15 million, 30% down, 12% annual, 20 years: principal PKR 10.5 million, monthly payment approximately PKR 115,614. Excludes fees, taxes and insurance; Islamic and variable-rate products require separate models.

# 20. Property and tenancy management

| Requirement ID | Functional requirement |
| --- | --- |
| FR-PM-001 | The system shall maintain landlord portfolios. |
| FR-PM-002 | The system shall maintain tenancy records. |
| FR-PM-003 | The system shall store rental agreements securely. |
| FR-PM-004 | The system shall track payment schedules. |
| FR-PM-005 | The system shall send rent reminders. |
| FR-PM-006 | The system shall manage maintenance. |
| FR-PM-007 | The system shall assign providers. |
| FR-PM-008 | The system shall track costs. |
| FR-PM-009 | The system shall record move-in and move-out. |
| FR-PM-010 | The system shall maintain inspections. |
| FR-PM-011 | The system shall track deposit records. |
| FR-PM-012 | The system shall generate statements. |
| FR-PM-013 | The system shall send renewal reminders. |
| FR-PM-014 | The system shall send document expiry reminders. |
| FR-PM-015 | The system shall report occupancy. |

# 21. Content management

| Requirement ID | Functional requirement |
| --- | --- |
| FR-CMS-001 | The system shall manage pages. |
| FR-CMS-002 | The system shall publish news. |
| FR-CMS-003 | The system shall publish blogs. |
| FR-CMS-004 | The system shall publish area guides. |
| FR-CMS-005 | The system shall publish investment guidance. |
| FR-CMS-006 | The system shall manage FAQs. |
| FR-CMS-007 | The system shall manage banners. |
| FR-CMS-008 | The system shall manage campaigns. |
| FR-CMS-009 | The system shall support multilingual content. |
| FR-CMS-010 | The system shall support editorial approval. |
| FR-CMS-011 | The system shall schedule publication. |
| FR-CMS-012 | The system shall maintain revisions. |
| FR-CMS-013 | The system shall manage SEO. |
| FR-CMS-014 | The system shall manage legal pages. |
| FR-CMS-015 | The system shall support preview and rollback. |

# 22. Reviews and reputation

| Requirement ID | Functional requirement |
| --- | --- |
| FR-REV-001 | The system shall allow eligible agent reviews. |
| FR-REV-002 | The system shall allow developer reviews. |
| FR-REV-003 | The system shall allow society reviews. |
| FR-REV-004 | The system shall support five-point ratings. |
| FR-REV-005 | The system shall moderate reviews. |
| FR-REV-006 | The system shall detect fake reviews. |
| FR-REV-007 | The system shall allow business responses. |
| FR-REV-008 | The system shall support reports and appeals. |
| FR-REV-009 | The system shall calculate aggregate scores. |
| FR-REV-010 | The system shall distinguish verified interactions. |

# 23. Notifications

| Item | Specification |
| --- | --- |
| Registration | Email, SMS |
| Enquiry | Email, app, optional SMS |
| Matching property / price change / expiry | Email, app |
| Verification / payment / subscription | Email, app |
| Visit | Email, app, optional SMS |
| Suspicious login | Email, app |
| Message | App, optional email |
| Complaint | Email, app |

Asynchronous delivery, consent, preferences, limits and marketing restrictions.

# 24. Administration

| Requirement ID | Functional requirement |
| --- | --- |
| FR-ADM-001 | The system shall manage accounts. |
| FR-ADM-002 | The system shall manage roles. |
| FR-ADM-003 | The system shall suspend fraudulent accounts. |
| FR-ADM-004 | The system shall manage listings. |
| FR-ADM-005 | The system shall approve or reject listings. |
| FR-ADM-006 | The system shall manage geography. |
| FR-ADM-007 | The system shall manage categories. |
| FR-ADM-008 | The system shall manage attributes. |
| FR-ADM-009 | The system shall manage verification. |
| FR-ADM-010 | The system shall manage finance configuration. |
| FR-ADM-011 | The system shall manage packages. |
| FR-ADM-012 | The system shall manage campaigns. |
| FR-ADM-013 | The system shall manage disputes. |
| FR-ADM-014 | The system shall manage agents and developers. |
| FR-ADM-015 | The system shall generate reports. |
| FR-ADM-016 | The system shall manage configuration. |
| FR-ADM-017 | The system shall manage integrations. |
| FR-ADM-018 | The system shall view health. |
| FR-ADM-019 | The system shall manage feature flags. |
| FR-ADM-020 | The system shall review audit logs. |
| FR-ADM-021 | The system shall require dual approval for sensitive operations. |
| FR-ADM-022 | The system shall manage retention. |
| FR-ADM-023 | The system shall manage announcements. |

# 25. Customer support

| Requirement ID | Functional requirement |
| --- | --- |
| FR-SUP-001 | The system shall create tickets. |
| FR-SUP-002 | The system shall assign officers. |
| FR-SUP-003 | The system shall categorize and prioritize. |
| FR-SUP-004 | The system shall maintain history. |
| FR-SUP-005 | The system shall submit evidence. |
| FR-SUP-006 | The system shall escalate unresolved complaints. |
| FR-SUP-007 | The system shall monitor service levels. |
| FR-SUP-008 | The system shall reopen tickets. |
| FR-SUP-009 | The system shall collect satisfaction. |
| FR-SUP-010 | The system shall manage ownership disputes. |
| FR-SUP-011 | The system shall manage fraud complaints. |
| FR-SUP-012 | The system shall manage payment complaints. |

# 26. System architecture

Start with a modular monolith, API-first, independently scalable search, media, notification and workers; selectively extract services as volumes grow.

Figure 8. Logical architecture

| Item | Specification |
| --- | --- |
| Presentation | Web/mobile |
| API | Contracts and request handling |
| Application | Use cases and orchestration |
| Domain | Business logic |
| Infrastructure | Storage and integration |
| Security | Identity and threat protection |
| Analytics | Reporting and AI |
| Integration | External services |

| Item | Specification |
| --- | --- |
| Frontend | Next.js, React, TypeScript, Tailwind |
| Backend | NestJS, Node.js |
| Mobile | Flutter |
| Database | PostgreSQL, PostGIS, Prisma with spatial SQL |
| Search / cache | OpenSearch, Redis |
| Queues | RabbitMQ or managed queues |
| GIS | MapLibre GL JS, QGIS, GeoServer |
| AI | Python, FastAPI, scikit-learn, XGBoost, PyTorch |
| Storage | S3-compatible |
| Identity | Keycloak or managed OIDC |
| API | OpenAPI, Swagger |
| Containers | Docker, Kubernetes when justified |
| IaC | Terraform |
| Monitoring | Prometheus, Grafana, OpenTelemetry |
| Logs / SIEM | OpenSearch, Wazuh |
| Version control / CI | Git, GitHub Actions or GitLab CI |
| Testing | Playwright, Postman, k6 |
| Formal methods | Rodin, Event-B, ProB |

# 27. Database design

| Item | Specification |
| --- | --- |
| Identity | users, roles, permissions, user_roles, sessions |
| Profiles | user_profiles, user_preferences, addresses |
| Organizations | organizations, agencies, branches, employees |
| Properties | properties, property_types, property_attributes |
| Listings | listings, listing_versions, listing_status_history |
| Media | property_images, property_videos, floor_plans |
| Locations | countries, provinces, districts, cities, localities |
| GIS | societies, phases, blocks, streets, plots, geometries |
| Developers | developers, projects, project_phases, project_units |
| Verification | verification_requests, evidence, decisions |
| Compliance | kyc_records, kyb_records, compliance_cases |
| CRM | leads, customers, activities, follow_ups |
| Appointments | appointments, availability_slots |
| Offers | property_offers, offer_history |
| Communication | conversations, messages, attachments |
| Finance | invoices, payments, refunds, subscriptions |
| Marketing | campaigns, advertisements, promotions |
| Reviews | ratings, reviews, review_reports |
| Support | tickets, ticket_messages, complaints |
| Content | pages, articles, media_assets |
| Management | tenancies, maintenance_requests, inspections |
| Analytics | property_events, price_history, market_indices |
| AI | valuation_reports, model_versions, prediction_records |
| Security | audit_logs, security_events, access_reviews |
| Governance | consents, retention_policies, legal_holds |

Figure 9. Conceptual entity relationships (parent to dependent)

| Item | Specification |
| --- | --- |
| id | UUID primary key |
| property_type_id / location_id | UUID foreign keys |
| title | VARCHAR(200) not null |
| description | TEXT required for publication |
| area_value / normalized_area_sqft | DECIMAL(18,4) positive |
| area_unit | VARCHAR(30) controlled |
| bedrooms / bathrooms | INTEGER nonnegative |
| construction_year | INTEGER valid year |
| latitude / longitude | DECIMAL(9,6) valid coordinates |
| geometry | PostGIS valid geometry |
| ownership_type | VARCHAR(50) controlled |
| possession_status | ENUM |
| created_at / updated_at | TIMESTAMPTZ required |
| deleted_at | TIMESTAMPTZ nullable |

Enforce referential integrity, unique IDs, atomic transactions and valid state transitions. Separate property from listing. Store financial values as decimal or integer minor units.

# 28. External interfaces and APIs

| Method | Endpoint (prefix /api/v1) | Purpose |
| --- | --- | --- |
| POST | /auth/register | Register |
| POST | /auth/login | Authenticate |
| POST | /auth/verify-otp | Verify OTP |
| GET | /users/me | Profile |
| PATCH | /users/me | Update profile |
| GET | /properties | Search |
| POST | /properties | Create |
| GET | /properties/:id | Retrieve |
| POST | /listings | Create listing |
| PATCH | /listings/:id | Update |
| POST | /listings/:id/submit | Moderate |
| POST | /listings/:id/archive | Archive |
| GET | /search | Advanced search |
| GET | /maps/properties | Spatial search |
| GET | /agents | Agents |
| GET | /projects | Projects |
| POST | /enquiries | Enquire |
| POST | /offers | Offer |
| POST | /appointments | Visit |
| POST | /verification | Verify |
| POST | /payments | Initiate |
| POST | /webhooks/payments | Callback |
| GET | /subscriptions | Subscriptions |
| POST | /valuations | Valuation |
| GET | /analytics/prices | Analytics |
| POST | /support/tickets | Support |

Versioned REST, documented schemas, standardized errors, authentication, object authorization, validation, request limits, rate limits and idempotent financial writes.

Example response: {"success":true,"data":{"listingId":"ZS-2026-000125","title":"10 Marla Residential House","propertyType":"HOUSE","purpose":"SALE","location":{"country":"Pakistan","province":"Punjab","city":"Sahiwal"},"price":{"amount":25000000,"currency":"PKR"},"area":{"value":10,"unit":"MARLA","squareFeet":2250,"squareFeetPerMarla":225},"bedrooms":5,"bathrooms":6,"status":"PUBLISHED","verification":{"identityVerified":true,"documentsReviewed":true,"authorityConfirmed":false}}}

# 29. Non-functional requirements

| Item | Specification |
| --- | --- |
| NFR-PER-001 Homepage LCP | ≤2.5 s p75 |
| NFR-PER-002 Read API | ≤500 ms p95 |
| NFR-PER-003 Search | ≤1 s p95 |
| NFR-PER-004 Map | ≤2 s p95 |
| NFR-PER-005 Write API | ≤1 s p95 |
| NFR-PER-006 Message delivery | ≤3 s p95 |
| NFR-PER-007 Indexing | ≤60 s p95 |
| NFR-PER-008 INP | ≤200 ms p75 |
| NFR-PER-009 Image processing | ≤30 s p95 |
| NFR-PER-010 AI valuation | ≤10 s p95 |

Specify workload, network, infrastructure, dataset and dependencies during testing. Targets are proposals, not measured capacity.

| Resource | Initial | Long-term |
| --- | --- | --- |
| Registered users | 100,000 | 10 million |
| Active listings | 100,000 | 5 million |
| Concurrent sessions | 1,000 | 100,000 |
| Agencies | 1,000 | 50,000 |
| Societies | 500 | 10,000 |
| Monthly enquiries | 100,000 | 10 million |

| Item | Specification |
| --- | --- |
| NFR-AVL-001 | 99.9% initial availability |
| NFR-AVL-002 | 99.95% mature availability |
| NFR-AVL-003 | RPO ≤15 minutes |
| NFR-AVL-004 | RTO ≤2 hours |
| NFR-AVL-005 | Daily full backup and continuous recovery logs |
| NFR-AVL-006 | Quarterly DR tests |
| NFR-AVL-007 | Continuous dependency monitoring |
| Usability | Responsive, consistent, clear errors, Urdu RTL |
| Accessibility | WCAG 2.2 AA, keyboard, screen reader, contrast, alt text |
| Maintainability | Modular design, standards, review, tests, architecture decisions |
| Portability | Modern browsers, Android/iOS, portable containers, open formats |

# 30. Cybersecurity

Figure 10. Defense in depth

| Requirement ID | Functional requirement |
| --- | --- |
| SEC-001 | The system shall enforce secure authentication. |
| SEC-002 | The system shall require staff MFA. |
| SEC-003 | The system shall implement RBAC. |
| SEC-004 | The system shall implement ABAC where required. |
| SEC-005 | The system shall enforce least privilege. |
| SEC-006 | The system shall separate duties. |
| SEC-007 | The system shall support privileged access management. |
| SEC-008 | The system shall use TLS 1.2 or higher. |
| SEC-009 | The system shall prefer TLS 1.3. |
| SEC-010 | The system shall encrypt sensitive data at rest. |
| SEC-011 | The system shall hash passwords with approved adaptive algorithm. |
| SEC-012 | The system shall prevent SQL injection. |
| SEC-013 | The system shall prevent XSS. |
| SEC-014 | The system shall prevent CSRF. |
| SEC-015 | The system shall prevent SSRF. |
| SEC-016 | The system shall prevent broken object authorization. |
| SEC-017 | The system shall prevent cross-organization access. |
| SEC-018 | The system shall validate uploads. |
| SEC-019 | The system shall scan malicious files. |
| SEC-020 | The system shall restrict sensitive downloads. |
| SEC-021 | The system shall rate limit. |
| SEC-022 | The system shall protect against bots and abuse. |
| SEC-023 | The system shall secure sessions. |
| SEC-024 | The system shall secure secrets. |
| SEC-025 | The system shall rotate keys and credentials. |
| SEC-026 | The system shall maintain tamper-resistant audit logs. |
| SEC-027 | The system shall alert on incidents. |
| SEC-028 | The system shall implement DLP. |
| SEC-029 | The system shall monitor database activity. |
| SEC-030 | The system shall encrypt backups. |
| SEC-031 | The system shall manage vulnerabilities. |
| SEC-032 | The system shall perform SCA. |
| SEC-033 | The system shall perform SAST. |
| SEC-034 | The system shall perform DAST. |
| SEC-035 | The system shall test infrastructure. |
| SEC-036 | The system shall conduct authorized penetration tests. |
| SEC-037 | The system shall secure mobile token storage. |
| SEC-038 | The system shall redact sensitive logs. |
| SEC-039 | The system shall prevent payment replay. |
| SEC-040 | The system shall maintain SBOM. |
| SEC-041 | The system shall secure dependencies and builds. |
| SEC-042 | The system shall monitor unauthorized scraping. |

| STRIDE threat | Example | Control |
| --- | --- | --- |
| Spoofing | Fake agent | MFA, verification |
| Tampering | Price change | Authorization, audit |
| Repudiation | Payment denial | Secure records |
| Information disclosure | CNIC leak | Encryption, DLP |
| Denial of service | API flooding | WAF, rate limits |
| Elevation of privilege | Admin access | RBAC, ABAC, tests |

| Operation | Customer | Agent | Verifier | Finance | Admin |
| --- | --- | --- | --- | --- | --- |
| Search | Yes | Yes | Yes | Yes | Yes |
| Own listing | Yes | Yes | No | No | Restricted |
| Agency edit | No | Authorized | No | No | Restricted |
| Documents | Own | Authorized | Assigned | No | Restricted |
| Verify | No | No | Assigned | No | Restricted |
| Refund | No | No | No | Authorized | Restricted |
| Roles | No | Agency | No | No | Authorized |
| Finance reports | Own | Agency | No | Authorized | Restricted |
| Audit | No | Limited | Limited | Limited | Authorized |

Super administrators do not automatically receive unrestricted access to private documents or financial data.

| Item | Specification |
| --- | --- |
| SAST | Semgrep, SonarQube |
| DAST | OWASP ZAP |
| SCA | Dependency-Check, Dependabot |
| Containers | Trivy |
| Secrets | Gitleaks |
| IaC | Checkov |
| Network | Wireshark, Nmap |
| SIEM | Wazuh |
| Interactive testing | Burp Suite |
| Formal verification | Rodin, ProB, Atelier B |

# 31. Formal specification and verification

| Item | Specification |
| --- | --- |
| Access control | No unauthorized protected access |
| Listings | No unapproved publication |
| Verification | Required evidence before badge |
| Reservation | No conflicting active exclusive reservations |
| Billing | No duplicate payment processing |
| Refund | Cannot exceed captured amount |
| Approval | No bypass |
| Isolation | No cross-agency access |

Preliminary Event-B invariants (not yet proved):

owner ∈ LISTING → USER

status ∈ LISTING → STATUS

∀ l · l ∈ LISTING ∧ status(l) = published ⇒ l ∈ approved

verified ⊆ evidenceValidated

reservedUnit ∈ activeReservation ↣ PROJECT_UNIT

∀ p · p ∈ PAYMENT ⇒ 0 ≤ refunded(p) ≤ captured(p)

∀ u,r · (u,r) ∈ agencyAccess ⇒ orgOf(r) ∈ memberships(u)

Figure 11. Formal verification process

Develop complete machines, contexts, guards, refinements and proof obligations during design.

# 32. Privacy and data protection

| Item | Specification |
| --- | --- |
| Public | Published ads |
| Internal | Operational reports |
| Confidential | Communications and business records |
| Restricted | CNIC, passport, ownership and financial evidence |
| Highly restricted | Keys, credentials and privileged security records |

| Requirement ID | Functional requirement |
| --- | --- |
| PRV-001 | The system shall collect necessary data only. |
| PRV-002 | The system shall record applicable consent. |
| PRV-003 | The system shall publish privacy notices. |
| PRV-004 | The system shall support privacy preferences. |
| PRV-005 | The system shall support eligible access requests. |
| PRV-006 | The system shall correct personal data. |
| PRV-007 | The system shall support lawful deletion. |
| PRV-008 | The system shall enforce retention schedules. |
| PRV-009 | The system shall securely dispose of expired data. |
| PRV-010 | The system shall protect sensitive geography. |
| PRV-011 | The system shall prevent unauthorized transfers. |
| PRV-012 | The system shall audit personal data access. |
| PRV-013 | The system shall investigate privacy incidents. |
| PRV-014 | The system shall enforce marketing opt-out. |
| PRV-015 | The system shall support legal holds. |

# 33. Pakistan legal and regulatory compliance

| Item | Specification |
| --- | --- |
| SECP | Corporate registration |
| FBR | Tax and applicable DNFBP |
| NADRA | Authorized identity checks |
| Provincial land authorities | Ownership records |
| Development authorities | Scheme approvals |
| SBP | Regulated payments |
| AML Act 2010 | Applicable AML/CFT |
| Registration Act 1908 | Property instruments |
| Transfer of Property Act 1882 | Transfers |
| Electronic Transactions Ordinance 2002 | Electronic transactions |
| Provincial consumer laws | Consumer rights and advertising |
| Applicable privacy and cyber laws | Data security |

Determine whether actual operations constitute regulated real estate activity. Where applicable support KYC, beneficial ownership, risk classification, PEP and sanctions screening, enhanced due diligence, suspicious activity cases, retention and authorized reporting. Legal counsel must approve terms, privacy, cookies, listing, refund, verification, agent/developer agreements, advertising, acceptable use, intellectual property and complaint policies before launch. Government and legal references require current validation.

# 34. Business rules

| Requirement ID | Functional requirement |
| --- | --- |
| BR-001 | The system shall ensure each published listing has an accountable owner. |
| BR-002 | The system shall complete mandatory fields before publication. |
| BR-003 | The system shall require positive prices. |
| BR-004 | The system shall require positive areas. |
| BR-005 | The system shall use defined local conversion standards. |
| BR-006 | The system shall prevent unapproved publication. |
| BR-007 | The system shall exclude expired listings from active search. |
| BR-008 | The system shall exclude sold or rented listings from availability. |
| BR-009 | The system shall accurately scope badges. |
| BR-010 | The system shall allow badge expiry or revocation. |
| BR-011 | The system shall prevent self-approval. |
| BR-012 | The system shall require agent advertising authority. |
| BR-013 | The system shall keep verification documents private. |
| BR-014 | The system shall label sponsored listings. |
| BR-015 | The system shall prevent duplicate charges. |
| BR-016 | The system shall authorize refunds. |
| BR-017 | The system shall make reservations concurrency-safe. |
| BR-018 | The system shall avoid guaranteed AI investment returns. |
| BR-019 | The system shall distinguish ads from ownership certification. |
| BR-020 | The system shall prevent silent alteration of financial and verification history. |
| BR-021 | The system shall isolate organization data. |
| BR-022 | The system shall retain legal-hold records securely. |
| BR-023 | The system shall prevent false verification on integration failure. |
| BR-024 | The system shall re-review material listing changes. |
| BR-025 | The system shall disclose fees before payment. |

# 35. Use cases

| ID / actor | Precondition and trigger | Success / exceptions |
| --- | --- | --- |
| UC-001 Owner / agent | Eligible account; add property, enter data, upload media, declare authority, submit | Validate, moderate, publish, audit; reject or return for correction |
| UC-002 Buyer / tenant | Search available; enter criteria | Eligible results, enquiry stored and notified; no results or invalid criteria |
| UC-003 Owner / verifier | Eligible property; submit evidence | Scoped decision and audit; request evidence or reject contradictions |
| UC-004 Listing owner | Eligible listing; select promotion | Confirmed payment, invoice, entitlement; failed payment or callback rejected |
| UC-005 Developer / customer | Available unit; request reservation | Atomic time-limited reservation; unavailable, invalid payment or conflict |

| ID | Use case |
| --- | --- |
| UC-006 | Register customer |
| UC-007 | Register agency |
| UC-008 | Register developer |
| UC-009 | Create society |
| UC-010 | Import map |
| UC-011 | Compare properties |
| UC-012 | Schedule visit |
| UC-013 | Submit offer |
| UC-014 | Request valuation |
| UC-015 | Report fraud |
| UC-016 | Renew subscription |
| UC-017 | Manage lead |
| UC-018 | Publish project |
| UC-019 | Request refund |
| UC-020 | Resolve complaint |
| UC-021 | Suspend account |
| UC-022 | Generate report |
| UC-023 | Manage rental |
| UC-024 | Publish article |
| UC-025 | Recover account |
| UC-026 | Revoke verification |
| UC-027 | Manage employee |
| UC-028 | Export personal data |
| UC-029 | Delete account |
| UC-030 | Respond to incident |

# 36. User interface

| Item | Specification |
| --- | --- |
| Public navigation | Home, Buy, Rent, Projects, Plot Finder, Agents, Societies, Invest, Tools, News |
| General | About, Contact, Careers |
| Marketplace | Buy, Rent, Sell, Wanted |
| Listings | Results, details, compare |
| Projects | Directory, details |
| Agents | Directory, profile |
| Societies | Directory, area guides |
| Maps | Plot finder, map search |
| Investment | Opportunities, trends |
| Tools | Valuation, calculators, converter |
| Content | News, blogs, research |
| Account | Login, registration, profile |
| Customer | Favorites, enquiries, appointments |
| Business | Listings, leads, reports |
| Admin | Users, listings, finance, security |
| Legal | Privacy, terms, complaints, refunds |
| Help | FAQs, tickets, safety |

Homepage prototype: prominent search, service tiles for Buy, Rent, Projects, Plot Finder, Calculators and Verification; featured property cards with photo, price, type and location. Illustrative examples: 10 marla house PKR 2.5 crore and apartment PKR 1.8 crore. Mobile apps support maps, favorites, notifications, listing creation, camera uploads, messaging, authentication, agent workflows and low bandwidth. Request permissions only when needed.

# 37. Cloud infrastructure and deployment

Figure 12. Deployment architecture

| Item | Specification |
| --- | --- |
| Local | Developer implementation |
| Development | Integration |
| Testing | Automated and manual tests |
| Staging | Production-like validation |
| UAT | Acceptance |
| Production | Live operations |
| DR | Recovery |

Do not copy production credentials or sensitive data indiscriminately into test environments.

Figure 13. DevSecOps pipeline

# 38. Backup and disaster recovery

| Requirement ID | Functional requirement |
| --- | --- |
| DR-001 | The system shall automate backups. |
| DR-002 | The system shall support point-in-time recovery. |
| DR-003 | The system shall encrypt sensitive backups. |
| DR-004 | The system shall maintain isolated immutable copies. |
| DR-005 | The system shall support geographically separate recovery. |
| DR-006 | The system shall test restoration. |
| DR-007 | The system shall maintain recovery procedures. |
| DR-008 | The system shall document escalation. |
| DR-009 | The system shall monitor replication. |
| DR-010 | The system shall support controlled failover and failback. |

# 39. Monitoring

| Item | Specification |
| --- | --- |
| Infrastructure | CPU, memory, disk, network |
| Availability | Uptime, health |
| Application | Latency, errors |
| Database | Slow queries, connections, replication |
| Search | Latency, indexing |
| Business | Registrations, listings, enquiries |
| Finance | Revenue, refunds, failures |
| Security | Failed logins, suspicious requests |
| Support | Resolution time, open tickets |
| AI | Errors, drift |
| GIS | Latency, invalid geometry |

# 40. Testing and quality assurance

Unit, integration, API, system, acceptance, regression, performance, load, stress, security, usability, accessibility, compatibility, GIS, AI, recovery, concurrency, migration, localization and formal verification testing.

| Test ID | Scenario | Expected result |
| --- | --- | --- |
| TC-001 | Valid registration | Account created |
| TC-002 | Invalid OTP | Rejected |
| TC-003 | Incomplete property | Validation error |
| TC-004 | City and price search | Matching results |
| TC-005 | Unauthorized edit | Denied |
| TC-006 | Approve listing | Searchable |
| TC-007 | Expired listing search | Excluded |
| TC-008 | Malicious upload | Blocked or quarantined |
| TC-009 | Duplicate callback | Processed once |
| TC-010 | Cross-agency access | Denied |
| TC-011 | Concurrent reservation | At most one active |
| TC-012 | Revoke badge | Removed and logged |
| TC-013 | Restore backup | Within RPO/RTO |
| TC-014 | Polygon search | Eligible results inside polygon |
| TC-015 | Unsupported valuation | Insufficient data |
| TC-016 | SQL syntax input | Safely handled |
| TC-017 | Excess refund | Rejected |
| TC-018 | Unauthenticated API | Authentication error |
| TC-019 | Staff without MFA | Denied |
| TC-020 | Deletion under legal hold | Restricted records retained lawfully |

# 41. Traceability matrix

| Objective | Requirements | Module | Tests |
| --- | --- | --- | --- |
| Advertising | FR-LST-001–028 | Listings | TC-003,006 |
| Discovery | FR-SRC-001–022 | Search | TC-004 |
| Trust | FR-VER-001–020 | Verification | TC-012 |
| Agency security | FR-AGT-001–020 | Agency | TC-010 |
| GIS | FR-GIS-001–016 | GIS | TC-014 |
| Finance | FR-PAY-001–018 | Billing | TC-009,017 |
| Inventory | FR-DEV-014 | Reservation | TC-011 |
| Security | SEC-001–042 | Security | TC-005,008 |
| Continuity | DR-001–010 | Recovery | TC-013 |
| AI | FR-AI-001–014 | AI | TC-015 |

Complete requirement-level traceability to architecture, implementation issue, tests, evidence and release before contractual baseline.

# 42. Implementation roadmap

| Phase | Months | Deliverables |
| --- | --- | --- |
| I | 1–2 | Requirements, feasibility, business model, threat model, Event-B, architecture, UI prototypes |
| II | 3–8 | MVP: website, authentication, listings, search, basic maps, agent directory/dashboard, enquiries, favorites, saved search, basic verification, moderation, admin, security and DR |
| III | 6–12 | Subscriptions, promotions, payments, CRM, developers, mobile, notifications, support |
| IV | 9–17 | GIS, plot finder, societies, inventory, verification, indices |
| V | 15–24 | AI valuation, fraud detection, intelligent search, rental management, investment analytics, APIs, expansion |

Indicative 24-month schedule assumes parallel teams and timely approvals.

# 43. Development team

| Item | Specification |
| --- | --- |
| Project director / manager | 1 each |
| Business analysts | 2 |
| Architects | 1–2 |
| UI/UX | 2 |
| Frontend | 3–4 |
| Backend | 4–6 |
| Mobile | 2–3 |
| Database | 1–2 |
| GIS | 2–3 |
| AI/ML | 2–3 |
| Cybersecurity | 2 |
| DevOps | 2 |
| QA | 3–4 |
| Formal methods | 1–2 |
| Technical writer / product manager | 1 each |

Corrected sum of listed roles: 29–39 personnel. Reduced MVP: approximately 10–15 experienced professionals. Separate operations, marketing, onboarding, verification, legal and support teams required.

# 44. Indicative budget

| Stage | PKR lakh (low–high) |
| --- | --- |
| Requirements / architecture | 15–30 |
| UI/UX | 10–20 |
| MVP | 60–120 |
| Mobile | 25–50 |
| CRM | 30–60 |
| GIS | 40–100 |
| AI | 30–80 |
| Verification | 20–50 |
| Security / QA | 25–50 |
| Cloud engineering | 15–30 |
| Total (corrected sum) | 270–590 |

PKR 2.7–5.9 crore preliminary estimate, not a verified quotation. Excludes marketing, field operations, data acquisition, integration fees, recurring cloud, map licensing, taxes, legal and contingency. Perform bottom-up estimation.

# 45. Risk management

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Fake ads | High | Moderation |
| Fraudulent agents | High | KYC/KYB |
| Unauthorized projects | High | Approval evidence |
| Insufficient inventory | High | Agent acquisition |
| Stale listings | High | Expiry and reconfirmation |
| Unavailable government APIs | High | Manual verification |
| Inaccurate maps | High | Licensed versioned maps |
| Data breach | Critical | Encryption and access controls |
| Payment failure | High | Reconciliation |
| Duplicate bookings | High | Atomic transactions |
| Poor AI accuracy | High | Data quality and uncertainty |
| Cloud cost | Medium | Capacity planning |
| Regulatory change | High | Configurable rules and legal review |
| Delays | Medium | Incremental delivery |
| Lock-in | Medium | Open standards |
| Low adoption | High | Pilot and marketing |
| Scraping | High | Rate limits |
| Provider outage | High | Retries and fallback |
| IP disputes | High | Original and licensed assets |

# 46. KPIs

Registered users, monthly active users, active and verified listings, registered agencies, enquiries, lead conversion, listing response time, monthly recurring revenue, customer acquisition cost, lifetime value, fraud rate, satisfaction, subscription renewal, search success and availability.

# 47. Future enhancements

International markets, auctions, VR tours, drone inspections, smart buildings, investment services, construction marketplace, maintenance, insurance referrals and multilingual AI. Blockchain evidence integrity may be evaluated but does not replace legal registration.

# 48. Deliverables

| ID | Deliverable |
| --- | --- |
| D-01 | Business Requirements Specification |
| D-02 | SRS |
| D-03 | Software Architecture Document |
| D-04 | High-Level Design |
| D-05 | Low-Level Design |
| D-06 | Database Design |
| D-07 | ER diagrams |
| D-08 | UML use case diagrams |
| D-09 | UML class diagrams |
| D-10 | UML sequence diagrams |
| D-11 | UI/UX specification |
| D-12 | API specification |
| D-13 | Cybersecurity architecture |
| D-14 | Threat model |
| D-15 | Event-B specification |
| D-16 | Formal verification report |
| D-17 | Test plan |
| D-18 | Test cases |
| D-19 | Source repository |
| D-20 | Web application |
| D-21 | Android application |
| D-22 | iOS application |
| D-23 | Admin portal |
| D-24 | Deployment documentation |
| D-25 | DR plan |
| D-26 | User manuals |
| D-27 | Administrator manuals |
| D-28 | Security assessment |
| D-29 | UAT report |
| D-30 | Maintenance and operations manual |

# 49. Final acceptance criteria

All mandatory requirements implemented; release traceability complete; functional and integration tests passed; performance demonstrated; no unresolved critical or high-risk vulnerabilities; selected critical invariants verified; backup and DR tested; legal review completed; documentation and procedures complete; stakeholder UAT approval.

# 50. Approval and sign-off

| Designation | Name | Signature | Date |
| --- | --- | --- | --- |
| Project sponsor |  |  |  |
| Project director |  |  |  |
| Product manager |  |  |  |
| Chief architect |  |  |  |
| Database architect |  |  |  |
| Cybersecurity lead |  |  |  |
| QA lead |  |  |  |
| Legal and compliance officer |  |  |  |

# 51. Engineering recommendation

| Item | Specification |
| --- | --- |
| Marketplace | Buying, selling, renting, leasing |
| Maps | GIS, society maps, plot finder |
| Verified | Identity, property and agency verification |
| Business | CRM and professional services |
| Projects | Developers and inventory |
| Intelligence | AI and market analytics |
| Property management | Tenancy, maintenance and portfolios |

Pilot in Sahiwal, then Lahore, Islamabad, Rawalpindi, Multan, Faisalabad and Karachi. Design nationwide coverage from the start.

# 52. Assumptions requiring approval

| Item | Specification |
| --- | --- |
| Brand | ZAMEENZONE working name |
| Pilot | Sahiwal |
| Period | 24 months |
| Architecture | Modular monolith with selective service separation |
| Approach | Agile, incremental DevSecOps |
| Formal verification | Event-B for critical modules |
| Languages | English and Urdu |
| Revenue | Listings, subscriptions, services |
| Escrow | Excluded initially |
| Government integrations | Formal authorization required |
| Budget and staffing | Preliminary estimates |

Stakeholder validation, field-level requirements, full use case specifications, legal review, final costing and complete traceability are required before contractual implementation.

Document conversion note: interactive examples are represented as static specifications, sample data and diagrams. Illustrative figures are not market evidence.

Proposed development baseline  •  December 2026                                      Page


---

# APPENDIX A — Figure content transcribed from the original DOCX (diagrams were images)

The diagrams in the DOCX were images and are not present in plain-text extraction. Their content is transcribed here so the build agent can follow them exactly.

## Figure 2. Listing lifecycle (state machine)
States: Draft, Submitted, Under review, Published, Rejected, Sold/rented, Expired, Withdrawn, Suspended, Archived.
Transitions:
- Draft -> Submitted
- Submitted -> Under review
- Under review -> Published
- Under review -> Rejected
- Rejected -> Draft (owner corrects and resubmits)
- Published -> Sold/rented
- Published -> Expired
- Published -> Withdrawn
- Published -> Suspended
- Sold/rented -> Archived
- Expired -> Archived
- Withdrawn -> Archived
- Suspended -> Archived
(Any other transition is invalid and must be rejected server-side. Renewal of an Expired listing, per FR-LST-014, must route back through the appropriate review path.)

## Figure 3. Buyer journey
Search -> Compare -> Review verification -> Contact -> Visit -> Non-binding offer -> Due diligence -> Authorized transaction -> Feedback.

## Figure 5. Verification workflow
Request -> Secure submission -> Risk checks -> Officer review -> (Authority confirmation | Additional evidence).
Additional evidence loops back to Secure submission.
Authority confirmation -> Decision -> (Scoped badge | Rejection / appeal).
Scoped badge -> Re-verification (badges expire and can be revoked).

## Figure 6. Lead lifecycle
New -> Contacted -> Qualified -> (Visit | Follow-up). Follow-up -> Visit. Visit -> Negotiation -> (Won | Lost).

## Other figures
Figure 1 (ecosystem), Figure 4 (inventory hierarchy: Project > Phase > Building > Floor > Unit), Figure 7 (AVM), Figure 8 (logical architecture), Figure 9 (ER relationships), Figure 10 (defense in depth), Figure 11 (formal verification), Figure 12 (deployment), Figure 13 (DevSecOps) are descriptive; their content is covered by the corresponding text sections.
