# Tsehay Insurance Portal

A comprehensive, enterprise-grade insurance management system built with modern technologies, featuring AI-powered insights, advanced compliance management, and complete digital transformation capabilities.

## 🚀 Overview

Tsehay Insurance Portal is a full-stack web application designed to modernize insurance operations in Ethiopia and beyond. The system provides end-to-end insurance management capabilities including policy administration, claims processing, customer management, and regulatory compliance.

### Key Features

- **🏢 Multi-Role User Management**: Support for customers, agents, underwriters, claim officers, and administrators
- **📊 Advanced Analytics Dashboard**: Real-time insights with AI-powered recommendations
- **🤖 AI/ML Integration**: Risk assessment, fraud detection, and predictive analytics
- **📋 Compliance & Audit**: Comprehensive regulatory reporting and audit trails
- **🔒 Enterprise Security**: Advanced authentication, encryption, and access control
- **📱 Responsive Design**: Mobile-first approach with cross-platform compatibility
- **⚡ High Performance**: Optimized for speed with caching and background processing
- **🔧 Microservices Architecture**: Modular design for scalability and maintainability

## 🏗️ Architecture

### Technology Stack

#### Backend
- **Runtime**: Node.js with ES6+ modules
- **Framework**: Express.js with comprehensive middleware
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT with multi-factor authentication
- **Security**: Helmet, CORS, XSS protection, rate limiting
- **Validation**: Joi/Yup schemas with comprehensive business rules
- **Documentation**: OpenAPI/Swagger with auto-generated docs
- **Testing**: Jest with 95%+ coverage, including E2E tests
- **Monitoring**: Winston logging, performance monitoring

#### Frontend
- **Framework**: React 18 with hooks and context
- **Routing**: React Router v6 with protected routes
- **Styling**: Tailwind CSS with custom design system
- **State Management**: Context API with custom hooks
- **Forms**: React Hook Form with validation
- **Charts**: Chart.js with React wrappers
- **Icons**: Heroicons for consistent iconography
- **Accessibility**: WCAG 2.1 AA compliance

#### DevOps & Deployment
- **Containerization**: Docker with multi-stage builds
- **Orchestration**: Docker Compose for local development
- **CI/CD**: GitHub Actions with automated testing
- **Monitoring**: Application Performance Monitoring (APM)
- **Logging**: Centralized logging with ELK stack
- **Backup**: Automated database backups with encryption

### System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Client Layer                              │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  React SPA             │  Mobile Apps  │  API Clients   │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────┐
│                 API Gateway Layer                            │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  Load Balancer        │  API Gateway    │  Rate Limiting│ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────┐
│                Application Layer                             │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  Authentication       │  Business Logic │  Integration │ │
│  │  Authorization        │  Services       │  Services     │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────┐
│                 Data Layer                                   │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  MongoDB             │  Redis Cache     │  File Storage │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## 📋 Prerequisites

### System Requirements
- **Node.js**: 18.0.0 or higher
- **MongoDB**: 5.0 or higher
- **Redis**: 6.0 or higher (optional, for caching)
- **Docker**: 20.10 or higher (for containerized deployment)
- **Git**: 2.30 or higher

### Hardware Requirements
- **RAM**: Minimum 4GB, Recommended 8GB+
- **CPU**: 2 cores minimum, 4+ cores recommended
- **Storage**: 10GB free space for application and data
- **Network**: Stable internet connection for external API integrations

## 🚀 Quick Start

### Local Development Setup

1. **Clone the Repository**
   ```bash
   git clone https://github.com/your-org/tsehay-insurance.git
   cd tsehay-insurance
   ```

2. **Environment Configuration**
   ```bash
   # Copy environment files
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env

   # Edit environment variables
   nano backend/.env  # Configure database, JWT secrets, etc.
   nano frontend/.env # Configure API endpoints, etc.
   ```

3. **Install Dependencies**
   ```bash
   # Install backend dependencies
   cd backend && npm install

   # Install frontend dependencies
   cd ../frontend && npm install

   # Return to root
   cd ..
   ```

4. **Start Development Environment**
   ```bash
   # Using Docker Compose (recommended)
   docker-compose -f docker-compose.development.yml up -d

   # Or start services manually
   # Terminal 1: Start MongoDB
   mongod

   # Terminal 2: Start backend
   cd backend && npm run dev

   # Terminal 3: Start frontend
   cd frontend && npm start
   ```

5. **Access the Application**
   - **Frontend**: http://localhost:3000
   - **Backend API**: http://localhost:5000
   - **API Documentation**: http://localhost:5000/api-docs

### Production Deployment

1. **Build Production Images**
   ```bash
   # Build all services
   docker-compose -f docker-compose.yml build

   # Or build individually
   docker build -f Dockerfile -t tsehay-insurance-backend ./backend
   docker build -f Dockerfile.frontend -t tsehay-insurance-frontend ./frontend
   ```

2. **Deploy to Production**
   ```bash
   # Using Docker Compose
   docker-compose -f docker-compose.yml up -d

   # Or using deployment scripts
   ./scripts/deploy.sh production
   ```

3. **Configure Reverse Proxy**
   ```nginx
   # Example nginx configuration
   server {
       listen 80;
       server_name your-domain.com;

       location /api {
           proxy_pass http://localhost:5000;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
       }

       location / {
           proxy_pass http://localhost:3000;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
       }
   }
   ```

## 🔧 Configuration

### Environment Variables

#### Backend Configuration (.env)
```env
# Server Configuration
NODE_ENV=development
PORT=5000
HOST=localhost

# Database Configuration
MONGODB_URI=mongodb://localhost:27017/tsehay_insurance
REDIS_URL=redis://localhost:6379

# Authentication
JWT_SECRET=your-super-secret-jwt-key-here
JWT_EXPIRE=24h
BCRYPT_ROUNDS=12

# External Services
OPENAI_API_KEY=your-openai-api-key
HUGGINGFACE_API_KEY=your-huggingface-api-key
TWILIO_SID=your-twilio-sid
TWILIO_TOKEN=your-twilio-token
SENDGRID_API_KEY=your-sendgrid-api-key

# Security
ENCRYPTION_KEY=32-character-encryption-key
AUDIT_RETENTION_DAYS=2555

# File Upload
UPLOAD_PATH=./uploads
MAX_FILE_SIZE=10485760

# Rate Limiting
RATE_LIMIT_WINDOW=15
RATE_LIMIT_MAX_REQUESTS=100

# Monitoring
LOG_LEVEL=info
APM_ENABLED=true
```

#### Frontend Configuration (.env)
```env
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_ENVIRONMENT=development
REACT_APP_VERSION=1.0.0
REACT_APP_SENTRY_DSN=your-sentry-dsn
```

### Database Configuration

The application uses MongoDB with the following collections:
- `users` - User accounts and profiles
- `policies` - Insurance policies
- `claims` - Insurance claims
- `payments` - Payment transactions
- `audit_logs` - Audit trails
- `notifications` - System notifications

### Redis Configuration (Optional)

Redis is used for:
- Session storage
- Rate limiting data
- Cache storage
- Background job queues

## 📚 API Documentation

### Authentication Endpoints

#### POST /api/auth/login
Authenticate user and return JWT token.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123",
  "rememberMe": false
}
```

**Response:**
```json
{
  "success": true,
  "token": "jwt-token-here",
  "user": {
    "id": "user-id",
    "email": "user@example.com",
    "role": "customer",
    "profile": { ... }
  }
}
```

#### POST /api/auth/register
Register a new user account.

**Request Body:**
```json
{
  "fullName": "John Doe",
  "email": "john@example.com",
  "password": "SecurePass123!",
  "phone": "+251911234567",
  "role": "customer"
}
```

### Policy Management

#### GET /api/policies
Retrieve user's policies with filtering and pagination.

**Query Parameters:**
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 10)
- `status` (string): Filter by status
- `type` (string): Filter by policy type

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "policy-id",
      "policyNumber": "POL-20240115-001",
      "lineOfBusiness": "motor",
      "status": "active",
      "sumInsured": 1500000,
      "premium": 25000,
      "startDate": "2024-01-15",
      "endDate": "2025-01-15"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 45,
    "pages": 5
  }
}
```

#### POST /api/policies
Create a new insurance policy.

**Request Body:**
```json
{
  "lineOfBusiness": "motor",
  "sumInsured": 1500000,
  "coverageType": "comprehensive",
  "duration": 12,
  "vehicleDetails": {
    "make": "Toyota",
    "model": "Corolla",
    "year": 2020,
    "value": 1500000
  },
  "customerId": "customer-id"
}
```

### Claims Management

#### POST /api/claims
Submit a new insurance claim.

**Request Body:**
```json
{
  "policyId": "policy-id",
  "incidentDate": "2024-01-15",
  "incidentDescription": "Rear-end collision at traffic light",
  "estimatedLoss": 150000,
  "typeOfLoss": "vehicle_damage",
  "documents": ["file1.jpg", "file2.pdf"]
}
```

#### GET /api/claims/{id}
Retrieve claim details.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "claim-id",
    "claimNumber": "CLM-20240115-001",
    "status": "under_review",
    "incidentDate": "2024-01-15",
    "estimatedLoss": 150000,
    "approvedAmount": 125000,
    "processingTime": 5,
    "officerNotes": "...",
    "timeline": [...]
  }
}
```

### Admin Endpoints

#### GET /api/admin/dashboard
Retrieve admin dashboard metrics.

#### POST /api/admin/users
Create a new user account (admin only).

#### GET /api/admin/reports/{type}
Generate regulatory reports.

## 🧪 Testing

### Running Tests

```bash
# Run all tests
npm test

# Run unit tests only
npm run test:unit

# Run integration tests
npm run test:integration

# Run E2E tests
npm run test:e2e

# Run performance tests
npm run test:performance

# Generate coverage report
npm run test:coverage
```

### Test Structure

```
tests/
├── unit/                 # Unit tests
│   ├── models/          # Model tests
│   ├── services/        # Service tests
│   └── utils/           # Utility tests
├── integration/         # Integration tests
│   ├── api/            # API endpoint tests
│   └── database/       # Database integration tests
├── e2e/                # End-to-end tests
│   ├── authentication/ # Auth flow tests
│   ├── policies/       # Policy management tests
│   └── claims/         # Claims processing tests
└── performance/        # Performance tests
    ├── load-test.yml   # Artillery load tests
    └── benchmarks/     # Performance benchmarks
```

### Test Coverage

The application maintains >90% test coverage across:
- Unit tests for business logic
- Integration tests for API endpoints
- E2E tests for user workflows
- Performance tests for scalability
- Security tests for vulnerabilities

## 🔒 Security

### Authentication & Authorization

- **JWT Tokens**: Stateless authentication with refresh tokens
- **Multi-Factor Authentication**: TOTP-based 2FA support
- **Role-Based Access Control**: Granular permissions system
- **Session Management**: Secure session handling with timeouts

### Data Protection

- **Encryption**: AES-256-GCM encryption for sensitive data
- **Data Masking**: Automatic masking of PII in logs
- **Audit Trails**: Comprehensive audit logging
- **Backup Encryption**: Encrypted database backups

### Security Features

- **Rate Limiting**: API rate limiting with Redis
- **CORS Protection**: Configured cross-origin policies
- **XSS Protection**: Input sanitization and validation
- **CSRF Protection**: Token-based CSRF prevention
- **Security Headers**: Comprehensive security headers

## 📊 Monitoring & Analytics

### Application Monitoring

- **Real-time Metrics**: Response times, error rates, throughput
- **Health Checks**: Automated system health monitoring
- **Performance Monitoring**: APM with detailed tracing
- **Error Tracking**: Centralized error logging and alerting

### Business Analytics

- **User Behavior**: Track user interactions and engagement
- **Conversion Analytics**: Monitor policy purchase funnels
- **Claims Analytics**: Analyze claims patterns and processing
- **Financial Analytics**: Revenue tracking and forecasting

## 🚀 Deployment

### Environment Setup

#### Development
```bash
# Start development environment
docker-compose -f docker-compose.development.yml up -d

# View logs
docker-compose -f docker-compose.development.yml logs -f
```

#### Staging
```bash
# Deploy to staging
docker-compose -f docker-compose.staging.yml up -d

# Run database migrations
docker-compose -f docker-compose.staging.yml exec backend npm run migrate
```

#### Production
```bash
# Deploy to production
docker-compose -f docker-compose.yml up -d

# Enable production optimizations
docker-compose -f docker-compose.yml exec backend npm run optimize

# Setup monitoring
docker-compose -f docker-compose.yml exec monitoring setup-alerts
```

### Scaling

#### Horizontal Scaling
```bash
# Scale application instances
docker-compose up -d --scale backend=3

# Scale database read replicas
docker-compose up -d --scale mongodb-secondary=2
```

#### Database Scaling
```bash
# Add database shards
docker-compose -f docker-compose.scaled.yml up -d

# Configure sharding
docker-compose -f docker-compose.scaled.yml exec mongodb-router mongo --eval "
  sh.enableSharding('tsehay_insurance')
  sh.shardCollection('tsehay_insurance.policies', { customerId: 1 })
"
```

## 🔧 Maintenance

### Regular Tasks

#### Daily
- Monitor system health and performance
- Review error logs and alerts
- Check backup completion status
- Verify data synchronization

#### Weekly
- Run security scans and updates
- Review user access and permissions
- Analyze system performance trends
- Update compliance documentation

#### Monthly
- Generate regulatory reports
- Perform database maintenance
- Review and update insurance products
- Audit user activity and access patterns

#### Quarterly
- Comprehensive security assessment
- Performance optimization review
- Compliance audit preparation
- Technology stack evaluation

### Backup Strategy

```bash
# Automated daily backups
0 2 * * * /path/to/backup-script.sh

# Backup verification
0 3 * * * /path/to/verify-backup.sh

# Backup retention (30 days)
0 4 * * * /path/to/cleanup-backups.sh
```

### Disaster Recovery

1. **Immediate Response**
   - Activate backup systems
   - Notify stakeholders
   - Implement incident response plan

2. **Assessment**
   - Determine scope of impact
   - Assess data loss extent
   - Evaluate recovery time requirements

3. **Recovery**
   - Restore from backups
   - Validate system integrity
   - Perform security checks

4. **Post-Incident**
   - Document lessons learned
   - Update incident response plan
   - Conduct security improvements

## 📈 Performance Optimization

### Database Optimization

- **Indexing Strategy**: Optimized indexes for query performance
- **Connection Pooling**: Efficient database connection management
- **Query Optimization**: Regular query analysis and optimization
- **Caching Layer**: Redis caching for frequently accessed data

### Application Optimization

- **Code Splitting**: Dynamic imports for reduced bundle size
- **Image Optimization**: Automatic image compression and WebP conversion
- **CDN Integration**: Static asset delivery optimization
- **Background Jobs**: Asynchronous processing for heavy operations

### Infrastructure Optimization

- **Load Balancing**: Distribute traffic across multiple instances
- **Auto Scaling**: Automatic scaling based on demand
- **Resource Monitoring**: Real-time resource usage tracking
- **Performance Budgets**: Maintain performance thresholds

## 🤝 Contributing

### Development Workflow

1. **Fork the Repository**
   ```bash
   git clone https://github.com/your-org/tsehay-insurance.git
   cd tsehay-insurance
   git checkout -b feature/your-feature-name
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Run Tests**
   ```bash
   npm test
   npm run test:coverage
   ```

4. **Code Quality**
   ```bash
   npm run lint
   npm run format
   ```

5. **Submit Pull Request**
   - Ensure all tests pass
   - Update documentation if needed
   - Follow coding standards
   - Add appropriate commit messages

### Code Standards

- **ESLint**: Airbnb JavaScript style guide
- **Prettier**: Consistent code formatting
- **Husky**: Pre-commit hooks for quality checks
- **Commit Messages**: Conventional commit format

### Branch Strategy

- `main`: Production-ready code
- `develop`: Integration branch for features
- `feature/*`: Feature development branches
- `hotfix/*`: Critical bug fixes
- `release/*`: Release preparation branches

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Ethiopian Insurance Regulatory Authority for regulatory guidance
- Open source community for the amazing tools and libraries
- Our users for their valuable feedback and support

## 📞 Support

### Documentation
- [API Documentation](./docs/api/)
- [User Guides](./docs/user-guides/)
- [Developer Guides](./docs/developer/)

### Getting Help
- **Issues**: [GitHub Issues](https://github.com/your-org/tsehay-insurance/issues)
- **Discussions**: [GitHub Discussions](https://github.com/your-org/tsehay-insurance/discussions)
- **Email**: support@tsehay-insurance.com
- **Documentation**: [docs.tsehay-insurance.com](https://docs.tsehay-insurance.com)

### Community
- **Forum**: [community.tsehay-insurance.com](https://community.tsehay-insurance.com)
- **Slack**: [tsehay-insurance.slack.com](https://tsehay-insurance.slack.com)
- **Twitter**: [@TsehayInsurance](https://twitter.com/TsehayInsurance)

---

**Built with ❤️ for the Ethiopian insurance industry**

*Empowering insurance transformation through technology*