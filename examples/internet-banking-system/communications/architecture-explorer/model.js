// The Internet Banking System of the fictional Big Bank, adapted from the example that runs through Simon Brown's
// "The C4 Model: Visualizing Software Architecture" (O'Reilly, 2026), chapters 3 to 8, and c4model.com.
// A model built from a description, not from code: no node has a path. The comments name the chapter each part
// follows and the rule of references/c4-semantics.md it illustrates.
window.MODEL = {
  project: {
    name: 'Internet Banking System',
    subtitle: 'examples/internet-banking-system · Big Bank (fictional)',
    title: 'Architecture map',
    id: 'internet-banking-system',
    intro: 'The worked example of the C4 model, adapted from Simon Brown\'s book "The C4 Model" (O\'Reilly, 2026) and c4model.com. ' +
      'Personal banking customers view their accounts, download statements and make payments online; the bank\'s existing Core Banking System keeps the banking data. ' +
      'Start at L1 (the system context), open the system for its five containers, open the Backend for its components, and the Core Banking System adapter for its code. ' +
      'The Dynamic tab walks through sign-in, viewing accounts and downloading a statement; Deployment shows the development and live environments. ' +
      'This model is based on a description, not on code: no box links to a file.'
  },
  view: {
    startLevel: 1,
    coherence: {
      ignore: [
        { rule: 'data.read-never-written', focus: 'entity:credentials', reason: 'Credentials are created at registration, a flow the book does not describe and this model leaves out.' }
      ]
    }
  },

  nodes: [
    // ───────────── Level 1: system context (book, chapter 3) ─────────────
    // S1: people and software systems are top-level. Only the elements with a direct relationship to the system in scope.
    { id: 'customer', type: 'person', classifiedBy: 'human-role', evidence: 'Book ch. 3: personal banking customers, a role of the bank\'s users', name: 'Personal Banking Customer', icon: 'user', sub: 'views balances · pays',
      tag: 'PERSON',
      desc: 'A customer of the bank, with one or more personal bank accounts, who views balances, downloads statements and makes payments online.' },
    { id: 'ibs', type: 'system', owner: 'Internet Banking team', classifiedBy: 'ownership', evidence: 'Book ch. 3: the system the team has been asked to build', kind: 'highlight', name: 'Internet Banking System', icon: 'tabler:building-bank', sub: 'accounts · statements · payments',
      tag: 'SOFTWARE SYSTEM',
      desc: 'Lets customers view information about their bank accounts, download statements and make payments over the web. The system in scope: one team builds and owns it.',
      notes: ['It is not a bank: accounts, customers and transactions stay in the Core Banking System; this system only offers a way to use them online.'] },
    // Ownership, not hosting (C4-SEMANTICS §2.1): the bank owns the Core Banking System but another team runs it, so it
    // is a neighbouring system (sibling), an opaque box from this team's point of view.
    { id: 'core-banking', type: 'sibling', owner: 'Core Banking System team (the bank)', classifiedBy: 'ownership', evidence: 'Book ch. 8: the Core Banking System team provides the development instance', name: 'Core Banking System', icon: 'database', sub: 'accounts · transactions',
      tag: 'SOFTWARE SYSTEM · OFF-THE-SHELF',
      desc: 'The bank\'s system of record for customers, accounts and transactions: an off-the-shelf product, run by its own team in the bank\'s data centre. Offers an XML/HTTPS API.',
      notes: ['Slow when asked for transactions older than one year: the reason the Internet Banking System caches statements.'] },
    // An external system: a service the bank uses, whose insides nobody here needs to know (book, chapter 4: SES vs S3).
    { id: 'ses', type: 'ext', owner: 'Amazon Web Services', classifiedBy: 'ownership', evidence: 'Book ch. 4: a service the bank only calls; its insides do not matter', name: 'Amazon SES', icon: 'mail', sub: 'sends e-mail',
      tag: 'SOFTWARE SYSTEM · AWS',
      desc: 'Amazon Simple Email Service: the e-mail delivery service the bank already uses through its AWS contract: multi-factor authentication codes, fraud alerts, notifications of payments.',
      url: 'https://aws.amazon.com/ses/' },

    // ───────────── Level 2: containers (book, chapter 4) ─────────────
    // A container is one application or one data store that must run for the system to work; each has a technology
    // (N2). Two technologies that cannot run in one process are two containers (C4-SEMANTICS §2.2, "same process" test).
    { id: 'spa', parent: 'ibs', type: 'container', runtime: 'browser', classifiedBy: 'runs-separately', name: 'Single-Page Application', icon: 'si:angular', tag: 'CONTAINER · JAVASCRIPT + ANGULAR',
      sub: 'UI in the browser', tech: ['JavaScript', 'Angular'],
      desc: 'All of the Internet Banking functionality for customers, running in their web browser.' },
    // The files the browser loads the SPA from. Named by what it holds, not by the server that hands it out: that differs
    // per environment (nginx on a laptop, an S3 bucket behind Cloudflare live) and belongs in the deployment.
    { id: 'static', parent: 'ibs', type: 'store', runtime: 'directory', classifiedBy: 'holds-data', name: 'Static Content', icon: 'folder', tag: 'DATA STORE · DIRECTORY',
      sub: 'HTML · CSS · JS', tech: ['HTML', 'CSS', 'JavaScript'],
      desc: 'The built single-page application: the HTML, CSS and JavaScript files a browser loads before the UI can start.' },
    { id: 'backend', parent: 'ibs', type: 'container', runtime: 'process', classifiedBy: 'runs-separately', kind: 'highlight', name: 'Backend API', icon: 'si:springboot', tag: 'CONTAINER · JAVA + SPRING BOOT',
      sub: 'JSON/HTTPS API', tech: ['Java', 'Spring Boot'],
      desc: 'Provides Internet Banking functionality to the UI as a JSON/HTTPS API. The only part reachable from the internet that talks to the Core Banking System, so it can be secured with firewalls and network zones.' },
    // A data store is a schema, not a database server (book, chapter 11): one MySQL schema owned by this system.
    { id: 'database', parent: 'ibs', type: 'store', runtime: 'schema', classifiedBy: 'holds-data', name: 'Credentials Database', icon: 'si:mysql', tag: 'DATA STORE · MYSQL SCHEMA',
      sub: 'usernames · password hashes', tech: ['MySQL'],
      desc: 'Stores the customers\' sign-in credentials. Kept here rather than in the Core Banking System, which is an off-the-shelf product that is costly to change.' },
    // An S3 bucket is a container, not an external system: the team decides what it holds and in which format, even though
    // AWS runs the service (book, chapter 4).
    { id: 'statements', parent: 'ibs', type: 'store', runtime: 'bucket', classifiedBy: 'holds-data', evidence: 'Book ch. 4: the team decides the objects, their layout and format, though AWS runs S3', name: 'Statement Store', icon: 'tabler:bucket', tag: 'DATA STORE · AMAZON S3 BUCKET',
      sub: 'cached PDF statements', tech: ['Amazon S3'],
      desc: 'Caches the PDF statements the backend has generated, so that customers do not wait on the Core Banking System for old transactions.' },

    // ───────────── Level 3: components of the Backend (book, chapter 5) ─────────────
    // Components run in the Backend's process and talk by method calls (C4-SEMANTICS §2.3).
    { id: 'signin-api', parent: 'backend', type: 'component', interface: 'POST /signin (REST controller)', name: 'Sign In API', tag: 'COMPONENT · SPRING MVC CONTROLLER',
      sub: 'sign-in endpoint', tech: ['Spring Web MVC'],
      desc: 'Lets customers sign in to the Internet Banking System.' },
    { id: 'accounts-api', parent: 'backend', type: 'component', interface: 'GET /accounts (REST controller)', name: 'Accounts Summary API', tag: 'COMPONENT · SPRING MVC CONTROLLER',
      sub: 'accounts endpoint', tech: ['Spring Web MVC'],
      desc: 'Gives customers a summary of their bank accounts.' },
    { id: 'statement-api', parent: 'backend', type: 'component', interface: 'GET /statements (REST controller)', name: 'Statement API', tag: 'COMPONENT · SPRING MVC CONTROLLER',
      sub: 'statements endpoint', tech: ['Spring Web MVC'],
      desc: 'Lets customers download a statement for a period as a PDF file.' },
    { id: 'security', parent: 'backend', type: 'component', interface: 'SecurityComponent (Spring bean)', name: 'Security Component', tag: 'COMPONENT · SPRING BEAN',
      sub: 'credentials · tokens', tech: ['Spring'],
      desc: 'Validates credentials against the Credentials Database, issues session tokens and validates them on every request. Sends e-mail when multi-factor authentication is on or a sign-in comes from a new location.' },
    { id: 'email', parent: 'backend', type: 'component', interface: 'EmailComponent (Spring bean)', name: 'E-mail Component', tag: 'COMPONENT · SPRING BEAN',
      sub: 'sends e-mail', tech: ['Spring', 'AWS SDK for Java'],
      desc: 'Sends e-mails to customers through Amazon Simple Email Service.' },
    { id: 'statement', parent: 'backend', type: 'component', interface: 'StatementComponent (Spring bean)', name: 'Statement Component', tag: 'COMPONENT · SPRING BEAN',
      sub: 'cache or generate', tech: ['Spring', 'AWS SDK for Java'],
      desc: 'Returns a statement from the Statement Store when it has been generated before; otherwise generates it from the transactions the Core Banking System returns, and caches it.' },
    { id: 'cbs-adapter', parent: 'backend', type: 'component', interface: 'CoreBankingSystemAdapter (interface)', name: 'Core Banking Adapter', tag: 'COMPONENT · SPRING BEAN',
      sub: 'XML requests · responses', tech: ['Spring'],
      desc: 'The Core Banking System adapter, a facade onto the Core Banking System: turns requests of the backend into XML calls and their XML answers into the backend\'s domain classes.' },

    // ───────────── Level 4: code of the Core Banking System Adapter (book, chapter 6) ─────────────
    // Only the component a reader needs to understand: one pair of request and response classes shows the pattern.
    { id: 'cbs-adapter-if', parent: 'cbs-adapter', type: 'code', name: 'CoreBankingSystemAdapter', tag: 'INTERFACE · PUBLIC',
      sub: 'the component\'s contract',
      desc: 'The public interface other components call: the contract of the component.' },
    { id: 'cbs-adapter-impl', parent: 'cbs-adapter', type: 'code', name: 'CoreBankingSystemAdapterImpl', tag: 'CLASS · PACKAGE-PRIVATE',
      sub: 'implements the contract',
      desc: 'The implementation behind the interface, hidden inside the package. Builds a request object per call and hands it to a pooled connection.' },
    { id: 'cbs-connection', parent: 'cbs-adapter', type: 'code', name: 'CoreBankingSystemConnection', tag: 'CLASS',
      sub: 'pooled XML/HTTPS',
      desc: 'Creates and pools connections to the Core Banking System; sends XML requests and receives XML responses.' },
    { id: 'accounts-request', parent: 'cbs-adapter', type: 'code', name: 'BankAccountsRequest', tag: 'CLASS',
      sub: 'request → XML',
      desc: 'Formats the XML document that asks for the bank accounts a customer owns. One such class per kind of request.' },
    { id: 'accounts-response', parent: 'cbs-adapter', type: 'code', name: 'BankAccountsResponse', tag: 'CLASS',
      sub: 'XML → domain',
      desc: 'Deserialises the Core Banking System\'s XML answer into the backend\'s own domain classes. One such class per kind of response.' }
  ],

  // Relationships: one direction, from the element that starts the interaction; a label that reads as a sentence from
  // source to target and ends with its preposition (book, chapter 10); the protocol where it crosses a process
  // boundary (between containers and systems) in `tech`, none for in-process calls between components (C4-SEMANTICS R5).
  edges: [
    // context
    { from: 'customer', to: 'spa', label: 'views accounts + pays using', summary: 'views accounts + pays using', kind: 'accent' },
    { from: 'customer', to: 'static', label: 'loads the UI from', tech: 'HTTPS', kind: 'accent' },
    { from: 'ses', to: 'customer', label: 'sends e-mails to', tech: 'SMTP', dashed: true },

    // SPA → Backend: declared between the most specific elements; at L2 they lift to one arrow labelled by `summary`
    { from: 'spa', to: 'signin-api', label: 'signs in with', tech: 'JSON/HTTPS', summary: 'makes API calls to' },
    { from: 'spa', to: 'accounts-api', label: 'gets accounts from', tech: 'JSON/HTTPS', summary: 'makes API calls to' },
    { from: 'spa', to: 'statement-api', label: 'gets statements from', tech: 'JSON/HTTPS', summary: 'makes API calls to' },

    // inside the Backend: in-process calls, no technology
    { from: 'signin-api', to: 'security', label: 'validates credentials using' },
    { from: 'accounts-api', to: 'security', label: 'validates token using' },
    { from: 'statement-api', to: 'security', label: 'validates token using' },
    { from: 'security', to: 'email', label: 'sends alerts using' },
    { from: 'accounts-api', to: 'cbs-adapter-if', label: 'gets accounts using' },
    { from: 'statement-api', to: 'statement', label: 'gets statement from' },
    { from: 'statement', to: 'cbs-adapter-if', label: 'gets transactions using' },

    // inside the Core Banking System Adapter
    { from: 'cbs-adapter-if', to: 'cbs-adapter-impl', label: 'dispatches to' },
    { from: 'cbs-adapter-impl', to: 'accounts-request', label: 'builds' },
    { from: 'cbs-adapter-impl', to: 'cbs-connection', label: 'sends requests via' },
    { from: 'cbs-adapter-impl', to: 'accounts-response', label: 'reads answers with' },

    // Backend → stores and other systems: across a process or network boundary, so with the protocol
    { from: 'security', to: 'database', label: 'reads credentials from', tech: 'JDBC', summary: 'reads from + writes to' },
    { from: 'statement', to: 'statements', label: 'reads + writes PDFs in', tech: 'AWS S3 API', summary: 'reads + writes PDFs in' },
    { from: 'email', to: 'ses', label: 'sends e-mail using', tech: 'AWS SES API', summary: 'sends e-mail using' },
    { from: 'cbs-connection', to: 'core-banking', label: 'makes API requests to', tech: 'XML/HTTPS', summary: 'makes API requests to' }
  ],

  // Dynamic diagrams (book, chapter 7): one feature each, through a subset of the static model. Steps follow the
  // message; a reply is marked as one.
  scenarios: [
    { id: 'sign-in', name: 'Sign in',
      desc: 'The sign-in feature at the component level of the Backend (book, chapter 7): the UI submits credentials, the security component checks them against the database and issues a session token.',
      actor: 'customer', goal: 'Get into Internet Banking', trigger: 'The customer submits the sign-in form',
      preconditions: ['The customer has credentials in the Credentials Database'],
      outcome: 'The UI holds a session token for the customer',
      steps: [
        { from: 'customer', to: 'spa', label: 'enters username + password' },
        { from: 'spa', to: 'signin-api', label: 'POST credentials · JSON/HTTPS' },
        { from: 'signin-api', to: 'security', label: 'validate(credentials)' },
        { from: 'security', to: 'database', label: 'SELECT user by username', reads: ['credentials.username', 'credentials.password_hash'] },
        { from: 'database', to: 'security', label: 'user record', reply: true },
        { from: 'security', to: 'email', label: 'when from a new location: alert' },
        { from: 'email', to: 'ses', label: 'SendEmail · AWS SES API' },
        { from: 'ses', to: 'customer', label: 'e-mail: new sign-in' },
        { from: 'security', to: 'signin-api', label: 'hash matches · session token', reply: true },
        { from: 'signin-api', to: 'spa', label: '200 · session token', reply: true }
      ] },
    { id: 'view-accounts', name: 'View account balances',
      desc: 'The UI asks for the customer\'s accounts; the Backend checks the token and asks the Core Banking System through its adapter, using one request and one response class.',
      actor: 'customer', goal: 'See the balance of every account', trigger: 'The customer opens the accounts page',
      preconditions: ['The customer is signed in (a valid session token)'],
      outcome: 'The UI shows the customer\'s accounts and balances',
      steps: [
        { from: 'customer', to: 'spa', label: 'opens accounts page' },
        { from: 'spa', to: 'accounts-api', label: 'GET accounts · JSON/HTTPS' },
        { from: 'accounts-api', to: 'security', label: 'validate(token)' },
        { from: 'accounts-api', to: 'cbs-adapter-if', label: 'getBankAccounts(customer)' },
        { from: 'cbs-adapter-if', to: 'cbs-adapter-impl', label: 'getBankAccounts(customer)' },
        { from: 'cbs-adapter-impl', to: 'accounts-request', label: 'new BankAccountsRequest' },
        { from: 'cbs-adapter-impl', to: 'cbs-connection', label: 'send(request)' },
        { from: 'cbs-connection', to: 'core-banking', label: 'XML request · HTTPS' },
        { from: 'core-banking', to: 'cbs-connection', label: 'XML response', reply: true },
        { from: 'cbs-adapter-impl', to: 'accounts-response', label: 'parse XML into accounts' },
        { from: 'accounts-api', to: 'spa', label: '200 · accounts + balances', reply: true }
      ] },
    { id: 'statement', name: 'Download a statement',
      desc: 'A cache in front of a slow dependency (book, chapters 4 and 5): a statement generated before comes from the Statement Store; otherwise it is generated from the Core Banking System\'s transactions and stored for next time. This walk-through shows a miss.',
      actor: 'customer', goal: 'Get a statement for a period as a PDF', trigger: 'The customer asks for a statement',
      preconditions: ['The customer is signed in (a valid session token)'],
      outcome: 'The customer has the PDF; the Statement Store holds it for the next request',
      steps: [
        { from: 'customer', to: 'spa', label: 'asks for a statement' },
        { from: 'spa', to: 'statement-api', label: 'GET statement · JSON/HTTPS' },
        { from: 'statement-api', to: 'security', label: 'validate(token)' },
        { from: 'statement-api', to: 'statement', label: 'getStatement(account, period)' },
        { from: 'statement', to: 'statements', label: 'GET cached PDF', reads: ['statement-pdf'] },
        { from: 'statements', to: 'statement', label: 'not found', reply: true },
        { from: 'statement', to: 'cbs-adapter-if', label: 'getTransactions(account, period)' },
        { from: 'cbs-adapter-if', to: 'cbs-adapter-impl', label: 'getTransactions(account, period)' },
        { from: 'cbs-adapter-impl', to: 'cbs-connection', label: 'send(request)' },
        { from: 'cbs-connection', to: 'core-banking', label: 'XML request · HTTPS' },
        { from: 'core-banking', to: 'cbs-connection', label: 'XML transactions', reply: true },
        { from: 'statement', to: 'statements', label: 'PUT generated PDF', writes: ['statement-pdf'] },
        { from: 'statement-api', to: 'spa', label: '200 · PDF', reply: true }
      ] }
  ],

  // The data, briefly: what each store holds (book, chapter 4: a store's description says what it stores).
  schemas: [
    { id: 'credentials-schema', name: 'Credentials schema', kind: 'relational', in: 'database',
      desc: 'Illustrative: the book says only that usernames and password hashes are kept here.' },
    { id: 'statement-objects', name: 'Statement objects', kind: 'object-store', in: 'statements',
      desc: 'One PDF object per account and statement period.' }
  ],
  entities: [
    { id: 'credentials', schema: 'credentials-schema', name: 'credentials', kind: 'table',
      desc: 'One row per customer who can sign in.',
      fields: [
        { name: 'username', type: 'varchar', pk: true },
        { name: 'password_hash', type: 'varchar' }
      ] },
    { id: 'statement-pdf', schema: 'statement-objects', name: 'statements/<account>/<period>.pdf', kind: 'object',
      desc: 'A generated statement, cached.' }
  ],

  // Deployment (book, chapter 8): one diagram per environment. The container diagram says nothing about servers,
  // Docker or load balancers; this does.
  deployment: {
    environments: [
      { id: 'development', name: 'Development',
        desc: 'A developer laptop inside the bank\'s network. The backend runs in a local JVM so it is easy to debug; nginx, MySQL, MinIO (S3-compatible) and a mock of SES run in Docker; the Core Banking System team provides a development instance.',
        nodes: [
          { id: 'bank-wan', name: 'Big Bank WAN', tech: 'Bank network', icon: 'building-bank',
            nodes: [
              { id: 'laptop', name: 'Developer laptop', tech: 'Microsoft Windows or Apple macOS', icon: 'device-laptop',
                nodes: [
                  { id: 'dev-browser', name: 'Web browser', tech: 'Chrome, Firefox, Safari or Edge',
                    containers: [{ of: 'spa' }] },
                  { id: 'dev-jvm', name: 'JVM', tech: 'Java, installed locally',
                    containers: [{ of: 'backend', tech: 'Spring Boot · http://localhost:8080' }] },
                  { id: 'dev-docker', name: 'Docker', tech: 'Docker Engine',
                    nodes: [
                      { id: 'dev-nginx', name: 'Web server', tech: 'nginx in Docker', containers: [{ of: 'static' }] },
                      { id: 'dev-mysql', name: 'Database server', tech: 'MySQL in Docker', containers: [{ of: 'database' }] },
                      { id: 'dev-minio', name: 'Object store', tech: 'MinIO in Docker (S3-compatible)', containers: [{ of: 'statements' }] },
                      { id: 'dev-ses-mock', name: 'Mock e-mail service', tech: 'Docker image from another bank team: logs e-mails, sends none',
                        systems: [{ of: 'ses', tech: 'SES-compatible mock' }] }
                    ] }
                ] },
              { id: 'bank-dc-dev', name: 'Big Bank data centre', tech: 'On-premises',
                nodes: [
                  { id: 'corebanking-dev', name: 'corebanking-dev', tech: 'Server', systems: [{ of: 'core-banking', tech: 'development instance' }] }
                ] }
            ] }
        ] },
      { id: 'live', name: 'Live',
        desc: 'Most of the system runs in AWS eu-west-1; the UI runs in the customer\'s browser and the Core Banking System in the bank\'s data centre, reached over AWS Direct Connect. Cloudflare holds the DNS names and caches the static content.',
        nodes: [
          { id: 'customer-computer', name: 'Customer\'s computer', tech: 'Any', icon: 'device-desktop',
            nodes: [
              { id: 'live-browser', name: 'Web browser', tech: 'Chrome, Firefox, Safari or Edge', containers: [{ of: 'spa' }] }
            ] },
          { id: 'cloudflare', name: 'Cloudflare', tech: 'DNS + proxy', icon: 'cloud',
            infra: [
              { id: 'dns-ib', name: 'ib.bigbank.com', tech: 'DNS CNAME · proxied and cached', desc: 'An alias of the static content bucket; Cloudflare caches the files.' },
              { id: 'dns-api', name: 'ib-api.bigbank.com', tech: 'DNS CNAME · not proxied', desc: 'An alias of the load balancer; API answers are not cacheable.' }
            ] },
          { id: 'aws', name: 'Amazon Web Services', tech: 'AWS', icon: 'cloud',
            nodes: [
              { id: 'eu-west-1', name: 'eu-west-1', tech: 'AWS region',
                nodes: [
                  { id: 's3-static', name: 'Amazon S3', tech: 'S3 bucket (static content)', containers: [{ of: 'static' }] },
                  { id: 'fargate', name: 'AWS Fargate', tech: 'Docker image', containers: [{ of: 'backend', tech: 'Spring Boot in Docker' }] },
                  { id: 'rds', name: 'Amazon RDS', tech: 'MySQL', containers: [{ of: 'database' }] },
                  { id: 's3-statements', name: 'Amazon S3', tech: 'S3 bucket (statements)', containers: [{ of: 'statements' }] },
                  { id: 'ses-region', name: 'Amazon SES', tech: 'AWS service', systems: [{ of: 'ses' }] }
                ],
                infra: [
                  { id: 'alb', name: 'Application Load Balancer', tech: 'AWS ALB', desc: 'Forwards API traffic to the backend.' }
                ] }
            ] },
          { id: 'bank-dc-live', name: 'Big Bank data centre', tech: 'On-premises',
            nodes: [
              { id: 'corebanking-live', name: 'corebanking-live', tech: 'Server', systems: [{ of: 'core-banking', tech: 'live instance' }] }
            ] }
        ],
        relationships: [
          { from: 'dns-ib', to: 's3-static', label: 'proxies + caches', tech: 'HTTPS' },
          { from: 'dns-api', to: 'alb', label: 'resolves to', tech: 'DNS' },
          { from: 'alb', to: 'fargate', label: 'forwards requests to', tech: 'HTTPS' },
          { from: 'eu-west-1', to: 'bank-dc-live', label: 'private network via', tech: 'AWS Direct Connect' }
        ] }
    ]
  },

  defaultPins: ['customer', 'spa', 'backend', 'security', 'cbs-adapter', 'core-banking', 'statements']
};
