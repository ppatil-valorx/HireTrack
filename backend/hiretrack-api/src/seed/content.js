// Demo content. All companies, people and institutes are fictional.

export const LOCATIONS = [
  'Ahmedabad',
  'Bengaluru',
  'Chennai',
  'Gurugram',
  'Hyderabad',
  'Jaipur',
  'Kochi',
  'Kolkata',
  'Mumbai',
  'Noida',
  'Pune',
  'Remote',
];

export const EXTRA_SKILLS = [
  'Agile',
  'Bootstrap',
  'Communication',
  'GraphQL',
  'Jest',
  'Leadership',
  'Material UI',
  'Problem Solving',
  'Sass',
  'Scrum',
  'Tailwind CSS',
  'Unit Testing',
  'Webpack',
];

export const RECRUITERS = [
  { name: 'Priya Sharma', email: 'priya@hiretrack.test', company: 'Nimbus Tech', home: 'Pune' },
  { name: 'Rahul Mehta', email: 'rahul@hiretrack.test', company: 'Kite Labs', home: 'Bengaluru' },
  { name: 'Ananya Iyer', email: 'ananya@hiretrack.test', company: 'BlueOrbit Analytics', home: 'Hyderabad' },
  { name: 'Vikram Singh', email: 'vikram@hiretrack.test', company: 'Saffron Fintech', home: 'Mumbai' },
  { name: 'Neha Kapoor', email: 'neha@hiretrack.test', company: 'GreenLeaf Retail', home: 'Gurugram' },
  { name: 'Karan Malhotra', email: 'karan@hiretrack.test', company: 'Tidal Health', home: 'Chennai' },
];

export const CANDIDATES = [
  {
    key: 'aarav',
    name: 'Aarav Patel',
    phone: '9876543210',
    location: 'Pune',
    headline: 'Frontend developer building Angular apps',
    skills: ['Angular', 'TypeScript', 'RxJS', 'HTML', 'CSS', 'REST APIs', 'Git'],
    experience: [
      {
        company: 'Pixel Forge Studios',
        title: 'Frontend Developer',
        startDate: '2023-07-01',
        current: true,
        description: 'Build Angular dashboards for logistics customers. Moved shared state into services and cut page load time by 30%.',
      },
      {
        company: 'CodeNest Solutions',
        title: 'Software Engineering Intern',
        startDate: '2023-01-01',
        endDate: '2023-06-30',
        description: 'Built reusable form components and API integration code in Angular.',
      },
    ],
    education: [
      { institute: 'Deccan College of Engineering', degree: 'B.E.', fieldOfStudy: 'Computer Engineering', startYear: 2019, endYear: 2023, grade: '8.4 CGPA' },
    ],
    resume: true,
  },
  {
    key: 'diya',
    name: 'Diya Shah',
    phone: '9822012345',
    location: 'Ahmedabad',
    headline: '',
    skills: ['HTML', 'CSS', 'JavaScript'],
    experience: [],
    education: [],
    resume: false,
  },
  {
    key: 'ishaan',
    name: 'Ishaan Verma',
    phone: '9845011223',
    location: 'Bengaluru',
    headline: 'Backend engineer working with Java and Spring Boot',
    skills: ['Java', 'Spring Boot', 'MySQL', 'Microservices', 'Docker', 'REST APIs'],
    experience: [
      {
        company: 'Orbitly Systems',
        title: 'Software Engineer',
        startDate: '2021-08-01',
        current: true,
        description: 'Own three Spring Boot services that process 2 million orders a day.',
      },
    ],
    education: [
      { institute: 'Malnad Institute of Technology', degree: 'B.Tech', fieldOfStudy: 'Information Technology', startYear: 2017, endYear: 2021, grade: '7.9 CGPA' },
    ],
    resume: true,
  },
  {
    key: 'kavya',
    name: 'Kavya Nair',
    phone: '9840022334',
    location: 'Chennai',
    headline: 'QA automation engineer',
    skills: ['Selenium', 'Cypress', 'Java', 'API Testing', 'Jira', 'Postman'],
    experience: [
      {
        company: 'Brightline Software',
        title: 'QA Engineer',
        startDate: '2022-06-01',
        current: true,
        description: 'Automated 400+ regression tests and set up nightly API test runs.',
      },
      {
        company: 'Testwise Labs',
        title: 'QA Intern',
        startDate: '2022-01-01',
        endDate: '2022-05-31',
        description: 'Wrote manual test cases and logged defects in Jira.',
      },
    ],
    education: [
      { institute: 'Coromandel Arts and Science College', degree: 'B.Sc', fieldOfStudy: 'Computer Science', startYear: 2019, endYear: 2022, grade: '82%' },
    ],
    resume: true,
  },
  {
    key: 'vivaan',
    name: 'Vivaan Gupta',
    phone: '9811033445',
    location: 'Gurugram',
    headline: 'DevOps engineer working with AWS and Kubernetes',
    skills: ['AWS', 'Docker', 'Kubernetes', 'Terraform', 'Linux', 'CI/CD'],
    experience: [
      {
        company: 'CloudPeak Infra',
        title: 'DevOps Engineer',
        startDate: '2020-02-01',
        current: true,
        description: 'Run 60+ services on Kubernetes and maintain Terraform modules for AWS.',
      },
      {
        company: 'Netweave Systems',
        title: 'System Administrator',
        startDate: '2018-07-01',
        endDate: '2020-01-31',
        description: 'Managed Linux servers and backups for 300 users.',
      },
    ],
    education: [
      { institute: 'Aravali Institute of Technology', degree: 'B.Tech', fieldOfStudy: 'Electronics and Communication', startYear: 2014, endYear: 2018, grade: '7.2 CGPA' },
    ],
    resume: true,
  },
  {
    key: 'sneha',
    name: 'Sneha Reddy',
    phone: '9849044556',
    location: 'Hyderabad',
    headline: 'Data analyst who enjoys turning SQL into decisions',
    skills: ['SQL', 'Python', 'Power BI', 'Excel', 'Statistics'],
    experience: [
      {
        company: 'Insightly Analytics',
        title: 'Data Analyst',
        startDate: '2024-03-01',
        current: true,
        description: 'Build weekly sales dashboards in Power BI for 12 regional managers.',
      },
    ],
    education: [
      { institute: 'Golconda Degree College', degree: 'B.Com', fieldOfStudy: 'Commerce', startYear: 2020, endYear: 2023, grade: '78%' },
    ],
    resume: true,
  },
  {
    key: 'aditya',
    name: 'Aditya Joshi',
    phone: '9820055667',
    location: 'Mumbai',
    headline: 'Full stack developer (React, Node.js)',
    skills: ['React', 'Node.js', 'JavaScript', 'MongoDB', 'Express', 'TypeScript'],
    experience: [
      {
        company: 'ShopSphere',
        title: 'Software Engineer',
        startDate: '2022-01-01',
        current: true,
        description: 'Built the checkout flow and order APIs for a marketplace with 1 lakh daily users.',
      },
      {
        company: 'Webloom Digital',
        title: 'Junior Web Developer',
        startDate: '2021-01-01',
        endDate: '2021-12-31',
        description: 'Built marketing websites and landing pages for clients.',
      },
    ],
    education: [
      { institute: 'Konkan College of Science', degree: 'B.Sc', fieldOfStudy: 'Information Technology', startYear: 2017, endYear: 2020, grade: '8.1 CGPA' },
    ],
    resume: true,
  },
  {
    key: 'meera',
    name: 'Meera Pillai',
    phone: '9886066778',
    location: 'Bengaluru',
    headline: 'Product designer focused on simple, accessible apps',
    skills: ['Figma', 'Wireframing', 'Prototyping', 'User Research', 'Design Systems'],
    experience: [
      {
        company: 'Northstar Labs',
        title: 'UI/UX Designer',
        startDate: '2023-05-01',
        current: true,
        description: 'Redesigned the onboarding flow and raised sign-up completion from 41% to 63%.',
      },
      {
        company: 'Freelance',
        title: 'UI Designer',
        startDate: '2022-06-01',
        endDate: '2023-04-30',
        description: 'Designed websites and mobile screens for small businesses.',
      },
    ],
    education: [
      { institute: 'Western Ghats School of Design', degree: 'B.Des', fieldOfStudy: 'Interaction Design', startYear: 2018, endYear: 2022, grade: '' },
    ],
    resume: true,
  },
  {
    key: 'rohan',
    name: 'Rohan Desai',
    phone: '9890077889',
    location: 'Pune',
    headline: 'Fresher looking for an Angular developer role',
    skills: ['Angular', 'TypeScript', 'HTML', 'CSS', 'Java'],
    experience: [],
    education: [
      { institute: 'Sahyadri Institute of Technology', degree: 'B.E.', fieldOfStudy: 'Information Technology', startYear: 2021, endYear: 2025, grade: '8.8 CGPA' },
    ],
    resume: true,
  },
  {
    key: 'tanvi',
    name: 'Tanvi Kulkarni',
    phone: '9811188990',
    location: 'Noida',
    headline: 'Python developer building Django APIs',
    skills: ['Python', 'Django', 'PostgreSQL', 'REST APIs', 'Docker'],
    experience: [
      {
        company: 'Ledgerline',
        title: 'Python Developer',
        startDate: '2023-02-01',
        current: true,
        description: 'Built invoice and payment APIs in Django used by 3,000 small businesses.',
      },
    ],
    education: [
      { institute: 'Yamuna Institute of Management', degree: 'MCA', fieldOfStudy: 'Computer Applications', startYear: 2020, endYear: 2022, grade: '8.0 CGPA' },
    ],
    resume: true,
  },
  {
    key: 'arjun',
    name: 'Arjun Nambiar',
    phone: '9840199001',
    location: 'Chennai',
    headline: 'Mobile developer working with Flutter',
    skills: ['Flutter', 'Dart', 'Firebase', 'Kotlin', 'REST APIs'],
    experience: [
      {
        company: 'AppHive',
        title: 'Mobile Developer',
        startDate: '2021-09-01',
        current: true,
        description: 'Shipped 4 Flutter apps with a combined 5 lakh downloads.',
      },
    ],
    education: [
      { institute: 'Marina Engineering College', degree: 'B.Tech', fieldOfStudy: 'Computer Science', startYear: 2017, endYear: 2021, grade: '7.6 CGPA' },
    ],
    resume: true,
  },
  {
    key: 'pooja',
    name: 'Pooja Bhatt',
    phone: '9829100112',
    location: 'Jaipur',
    headline: 'Salesforce developer (Apex, LWC)',
    skills: ['Salesforce', 'Apex', 'LWC', 'SOQL', 'REST APIs'],
    experience: [
      {
        company: 'CloudKraft Consulting',
        title: 'Salesforce Developer',
        startDate: '2020-11-01',
        current: true,
        description: 'Delivered 15 Salesforce projects for retail and banking clients.',
      },
    ],
    education: [
      { institute: 'Pink City Institute of Engineering', degree: 'B.Tech', fieldOfStudy: 'Computer Science', startYear: 2016, endYear: 2020, grade: '7.8 CGPA' },
    ],
    resume: true,
  },
];

export const ROLE_CATALOG = {
  'Angular Developer': {
    skills: ['Angular', 'TypeScript', 'RxJS', 'HTML', 'CSS'],
    extras: ['REST APIs', 'Git', 'Jest', 'Sass'],
    team: 'frontend',
    area: 'our customer dashboards',
    duties: [
      'Build new screens and reusable components in Angular',
      'Integrate REST APIs and handle loading and error states',
      'Review pull requests and improve the performance of existing pages',
    ],
  },
  'React Developer': {
    skills: ['React', 'JavaScript', 'TypeScript', 'CSS'],
    extras: ['Redux', 'Next.js', 'Jest', 'Git'],
    team: 'frontend',
    area: 'our online storefront',
    duties: [
      'Build responsive pages and components in React',
      'Turn Figma designs into polished, accessible UI',
      'Write tests and fix production issues quickly',
    ],
  },
  'Frontend Engineer': {
    skills: ['JavaScript', 'TypeScript', 'HTML', 'CSS'],
    extras: ['Angular', 'React', 'Accessibility', 'Figma'],
    team: 'web platform',
    area: 'the shared UI library used by every product team',
    duties: [
      'Build accessible, reusable UI components',
      'Improve page speed and Core Web Vitals',
      'Document components and help other teams adopt them',
    ],
  },
  'Full Stack Developer': {
    skills: ['Angular', 'Node.js', 'TypeScript', 'MongoDB'],
    extras: ['Express', 'Docker', 'AWS'],
    team: 'product engineering',
    area: 'features end to end, from the database to the UI',
    duties: [
      'Design APIs and data models for new features',
      'Build the matching Angular screens',
      'Deploy and monitor features in production',
    ],
  },
  'Node.js Developer': {
    skills: ['Node.js', 'Express', 'JavaScript', 'MongoDB'],
    extras: ['REST APIs', 'Docker', 'Redis'],
    team: 'backend',
    area: 'the APIs behind our web and mobile apps',
    duties: [
      'Build and maintain REST APIs in Node.js',
      'Design MongoDB collections and indexes',
      'Add logging, monitoring and automated tests',
    ],
  },
  'Java Backend Developer': {
    skills: ['Java', 'Spring Boot', 'MySQL', 'REST APIs'],
    extras: ['Microservices', 'Kafka', 'Docker'],
    team: 'backend',
    area: 'high-traffic Spring Boot services',
    duties: [
      'Build microservices with Spring Boot',
      'Write efficient SQL and tune slow queries',
      'Take part in design reviews and on-call rotations',
    ],
  },
  'Python Developer': {
    skills: ['Python', 'Django', 'PostgreSQL', 'REST APIs'],
    extras: ['FastAPI', 'Celery', 'Docker'],
    team: 'backend',
    area: 'internal tools and data APIs',
    duties: [
      'Build web services with Django',
      'Write background jobs and third-party integrations',
      'Keep code quality high with reviews and tests',
    ],
  },
  '.NET Developer': {
    skills: ['C#', '.NET', 'SQL Server', 'REST APIs'],
    extras: ['Azure', 'Entity Framework'],
    team: 'enterprise apps',
    area: 'business applications used by our operations team',
    duties: [
      'Build features in C# and .NET',
      'Maintain SQL Server databases and stored procedures',
      'Deploy services to Azure',
    ],
  },
  'QA Automation Engineer': {
    skills: ['Selenium', 'Java', 'API Testing', 'Jira'],
    extras: ['Cypress', 'Postman', 'TestNG'],
    team: 'quality engineering',
    area: 'test automation for web and API releases',
    duties: [
      'Write and maintain automated UI and API tests',
      'Plan test coverage for new features',
      'Report and track defects until they are fixed',
    ],
  },
  'DevOps Engineer': {
    skills: ['AWS', 'Docker', 'Kubernetes', 'CI/CD'],
    extras: ['Terraform', 'Linux', 'Jenkins'],
    team: 'platform',
    area: 'our cloud infrastructure and release pipelines',
    duties: [
      'Manage AWS infrastructure with Terraform',
      'Run and scale services on Kubernetes',
      'Improve CI/CD pipelines and monitoring',
    ],
  },
  'Cloud Engineer': {
    skills: ['Azure', 'Networking', 'Terraform', 'Linux'],
    extras: ['AWS', 'PowerShell'],
    team: 'infrastructure',
    area: 'our Azure landing zone and networks',
    duties: [
      'Set up and secure cloud networks',
      'Automate infrastructure with code',
      'Help teams move services to the cloud',
    ],
  },
  'Data Analyst': {
    skills: ['SQL', 'Excel', 'Power BI', 'Statistics'],
    extras: ['Python', 'Tableau'],
    team: 'analytics',
    area: 'reports and dashboards for business teams',
    duties: [
      'Write SQL to answer business questions',
      'Build Power BI dashboards',
      'Present findings to managers in clear language',
    ],
  },
  'Data Engineer': {
    skills: ['Python', 'SQL', 'Spark', 'Airflow'],
    extras: ['AWS', 'Kafka'],
    team: 'data platform',
    area: 'batch and streaming data pipelines',
    duties: [
      'Build reliable pipelines with Spark and Airflow',
      'Model data for analysts and data scientists',
      'Monitor data quality and fix broken jobs',
    ],
  },
  'Machine Learning Engineer': {
    skills: ['Python', 'Machine Learning', 'TensorFlow', 'SQL'],
    extras: ['PyTorch', 'MLOps'],
    team: 'AI',
    area: 'recommendation and forecasting models',
    duties: [
      'Train and evaluate machine learning models',
      'Turn experiments into production services',
      'Monitor model accuracy over time',
    ],
  },
  'UI/UX Designer': {
    skills: ['Figma', 'Wireframing', 'Prototyping', 'User Research'],
    extras: ['Design Systems', 'Accessibility'],
    team: 'design',
    area: 'the experience of our web and mobile apps',
    duties: [
      'Run user research and usability tests',
      'Create wireframes, prototypes and final designs in Figma',
      'Grow our design system together with the frontend team',
    ],
  },
  'Flutter Developer': {
    skills: ['Flutter', 'Dart', 'Firebase', 'REST APIs'],
    extras: ['Git', 'Kotlin'],
    team: 'mobile',
    area: 'our Android and iOS apps',
    duties: [
      'Build cross-platform app screens in Flutter',
      'Integrate REST APIs and push notifications',
      'Publish releases to the app stores',
    ],
  },
  'Android Developer': {
    skills: ['Kotlin', 'Android', 'Jetpack Compose', 'REST APIs'],
    extras: ['Firebase', 'Java'],
    team: 'mobile',
    area: 'our Android app',
    duties: [
      'Build features in Kotlin with Jetpack Compose',
      'Improve app start-up time and stability',
      'Work with backend teams on API changes',
    ],
  },
  'Salesforce Developer': {
    skills: ['Salesforce', 'Apex', 'LWC', 'SOQL'],
    extras: ['REST APIs', 'Git'],
    team: 'CRM',
    area: 'our Salesforce org for sales and service teams',
    duties: [
      'Build Apex classes, triggers and Lightning Web Components',
      'Write SOQL queries and integrations',
      'Support admins with automation and deployments',
    ],
  },
  'Business Analyst': {
    skills: ['Requirements Gathering', 'SQL', 'Jira', 'Communication'],
    extras: ['Excel', 'Agile'],
    team: 'operations',
    area: 'process improvements across teams',
    duties: [
      'Gather and document requirements from stakeholders',
      'Write user stories and acceptance criteria',
      'Analyse data to measure the impact of changes',
    ],
  },
  'Product Manager': {
    skills: ['Product Strategy', 'Roadmapping', 'Analytics', 'Communication'],
    extras: ['Jira', 'Agile'],
    team: 'product',
    area: 'one of our core product areas',
    duties: [
      'Own the roadmap and prioritise the backlog',
      'Talk to customers and turn problems into clear requirements',
      'Work with engineering and design to ship on time',
    ],
  },
  'Technical Support Engineer': {
    skills: ['Troubleshooting', 'Linux', 'Networking', 'Communication'],
    extras: ['SQL', 'Jira'],
    team: 'customer support',
    area: 'technical issues raised by customers',
    duties: [
      'Troubleshoot issues across our web and API products',
      'Reproduce bugs and escalate them with clear details',
      'Write help articles for common problems',
    ],
  },
  'Technical Writer': {
    skills: ['Technical Writing', 'API Documentation', 'Markdown'],
    extras: ['Git', 'Communication'],
    team: 'developer experience',
    area: 'API and product documentation',
    duties: [
      'Write guides, tutorials and API reference pages',
      'Work with engineers to keep docs accurate',
      'Improve the structure and search of our docs site',
    ],
  },
};

export const LEVEL_TEXT = {
  fresher: '0-1 years of experience; final-year students and recent graduates are welcome',
  junior: '1-3 years of professional experience',
  mid: '3-6 years of professional experience',
  senior: '6+ years of experience, including mentoring others',
};

export const BENEFITS = [
  'Health insurance for you and your family',
  'Flexible working hours',
  'Hybrid work with 3 office days a week',
  'Yearly learning budget for courses and certifications',
  'Annual performance bonus',
  'Paid parental leave',
  'Free lunch on office days',
];

// The first jobs are fixed so demos and the Postman collection can rely on them.
// recruiter = index in RECRUITERS. lastDateToApply = posted date + openDays.
export const FIXED_JOBS = [
  { recruiter: 0, role: 'Angular Developer', level: 'junior', type: 'full-time', location: 'Pune', postedDaysAgo: 6, openDays: 45 },
  { recruiter: 0, role: 'Java Backend Developer', level: 'senior', type: 'full-time', location: 'Pune', postedDaysAgo: 12, openDays: 40 },
  { recruiter: 0, role: 'Angular Developer', level: 'fresher', type: 'internship', location: 'Remote', postedDaysAgo: 3, openDays: 30 },
  { recruiter: 0, role: 'QA Automation Engineer', level: 'mid', type: 'contract', location: 'Bengaluru', postedDaysAgo: 20, openDays: 40, closedDaysAgo: 2 },
  { recruiter: 0, role: 'DevOps Engineer', level: 'mid', type: 'full-time', location: 'Pune', postedDaysAgo: 40, openDays: 30 },
  { recruiter: 1, role: 'Frontend Engineer', level: 'mid', type: 'full-time', location: 'Bengaluru', postedDaysAgo: 9, openDays: 35 },
  { recruiter: 1, role: 'React Developer', level: 'junior', type: 'full-time', location: 'Bengaluru', postedDaysAgo: 4, openDays: 30 },
  { recruiter: 2, role: 'Full Stack Developer', level: 'mid', type: 'full-time', location: 'Hyderabad', postedDaysAgo: 7, openDays: 30 },
  { recruiter: 2, role: 'Data Analyst', level: 'junior', type: 'full-time', location: 'Hyderabad', postedDaysAgo: 15, openDays: 45 },
  { recruiter: 3, role: 'Angular Developer', level: 'mid', type: 'full-time', location: 'Mumbai', postedDaysAgo: 30, openDays: 45 },
  { recruiter: 4, role: 'Node.js Developer', level: 'junior', type: 'full-time', location: 'Gurugram', postedDaysAgo: 10, openDays: 30 },
  { recruiter: 5, role: 'Flutter Developer', level: 'mid', type: 'full-time', location: 'Chennai', postedDaysAgo: 8, openDays: 30 },
];

// Fixed applications. job = index in FIXED_JOBS (job id = index + 1).
export const FIXED_APPLICATIONS = [
  { job: 0, candidate: 'aarav', stage: 'interview', interview: { status: 'scheduled', mode: 'online', durationMinutes: 45 } },
  { job: 0, candidate: 'rohan', stage: 'applied' },
  { job: 0, candidate: 'meera', stage: 'applied' },
  { job: 0, candidate: 'tanvi', stage: 'applied' },
  { job: 0, candidate: 'pooja', stage: 'screening' },
  { job: 0, candidate: 'kavya', stage: 'screening' },
  { job: 0, candidate: 'vivaan', stage: 'interview', interview: null },
  { job: 0, candidate: 'arjun', stage: 'offer', offerSalary: 850000 },
  { job: 0, candidate: 'aditya', stage: 'hired', offerSalary: 900000 },
  { job: 0, candidate: 'ishaan', stage: 'rejected', reason: 'Strong backend profile, but this role needs more Angular experience.' },
  { job: 0, candidate: 'sneha', stage: 'withdrawn' },
  { job: 5, candidate: 'aarav', stage: 'screening' },
  { job: 7, candidate: 'aarav', stage: 'applied' },
  { job: 9, candidate: 'aarav', stage: 'rejected', reason: 'We went ahead with a candidate who has fintech experience.' },
];

export const NOTES = [
  { job: 0, candidate: 'aarav', daysAgo: 3, text: 'Strong RxJS basics in the screening call. Good communication.' },
  { job: 0, candidate: 'aarav', daysAgo: 2, text: 'Technical round with the frontend lead booked. Focus on forms and performance.' },
  { job: 0, candidate: 'arjun', daysAgo: 1, text: 'Offer shared. Expects an answer by Friday.' },
];
