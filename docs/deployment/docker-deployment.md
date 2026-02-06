# Docker Deployment Guide

This guide covers deploying the Tsehay Insurance Portal using Docker and related container technologies.

## Prerequisites

### System Requirements
- **Docker**: 20.10.0 or higher
- **Docker Compose**: 2.0.0 or higher
- **RAM**: Minimum 4GB, Recommended 8GB+
- **CPU**: 2 cores minimum, 4+ cores recommended
- **Storage**: 20GB free space for containers and data
- **Network**: Stable internet connection

### Required Software
```bash
# Install Docker (Ubuntu/Debian)
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Verify installations
docker --version
docker-compose --version
```

## Quick Start Deployment

### 1. Clone and Setup
```bash
# Clone the repository
git clone https://github.com/your-org/tsehay-insurance.git
cd tsehay-insurance

# Create environment file
cp .env.example .env.production

# Edit environment variables
nano .env.production
```

### 2. Environment Configuration

Create `.env.production` with the following variables:

```env
# Application
NODE_ENV=production
PORT=5000

# Database
MONGODB_URI=mongodb://mongodb:27017/tsehay_insurance_prod
REDIS_URL=redis://redis:6379

# Security
JWT_SECRET=your-production-jwt-secret-here
ENCRYPTION_KEY=32-character-encryption-key
SESSION_SECRET=your-session-secret-here

# External Services
OPENAI_API_KEY=your-openai-key
HUGGINGFACE_API_KEY=your-huggingface-key
TWILIO_SID=your-twilio-sid
TWILIO_TOKEN=your-twilio-token
SENDGRID_API_KEY=your-sendgrid-key

# File Storage
AWS_ACCESS_KEY_ID=your-aws-key
AWS_SECRET_ACCESS_KEY=your-aws-secret
AWS_REGION=africa-south-1
S3_BUCKET=tsehay-insurance-prod

# Monitoring
SENTRY_DSN=your-sentry-dsn
APM_ENABLED=true
LOG_LEVEL=info
```

### 3. SSL Certificate Setup

```bash
# Create SSL directory
mkdir -p ssl

# Generate self-signed certificate (for testing)
openssl req -x509 -newkey rsa:4096 -keyout ssl/key.pem -out ssl/cert.pem -days 365 -nodes \
  -subj "/C=ET/ST=Addis Ababa/L=Addis Ababa/O=Tsehay Insurance/CN=your-domain.com"

# For production, use Let's Encrypt or your CA certificate
```

### 4. Deploy with Docker Compose

```bash
# Build and start all services
docker-compose -f docker-compose.yml up -d --build

# Check service status
docker-compose ps

# View logs
docker-compose logs -f
```

### 5. Verify Deployment

```bash
# Check application health
curl https://your-domain.com/api/health

# Check database connection
docker-compose exec backend npm run db:check

# Verify SSL
curl -I https://your-domain.com
```

## Production Deployment Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Load Balancer (nginx)                     │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  SSL Termination  │  Rate Limiting  │  Static Files     │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────┐
│                    Application Layer                         │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  Frontend (React) │  Backend (Node.js) │  API Gateway    │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────┐
│                    Data Layer                                │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  MongoDB          │  Redis Cache      │  File Storage    │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## Docker Compose Configuration

### Production docker-compose.yml

```yaml
version: '3.8'

services:
  # Reverse Proxy & Load Balancer
  nginx:
    image: nginx:alpine
    container_name: tsehay-nginx
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/ssl:/etc/nginx/ssl:ro
      - ./nginx/logs:/var/log/nginx
    depends_on:
      - frontend
      - backend
    networks:
      - tsehay-network
    restart: unless-stopped

  # Frontend Application
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile.prod
    container_name: tsehay-frontend
    environment:
      - REACT_APP_API_URL=https://api.your-domain.com
      - REACT_APP_ENVIRONMENT=production
    volumes:
      - ./frontend/build:/usr/share/nginx/html:ro
    networks:
      - tsehay-network
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:80"]
      interval: 30s
      timeout: 10s
      retries: 3

  # Backend API
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: tsehay-backend
    env_file:
      - .env.production
    volumes:
      - ./backend/uploads:/app/uploads
      - ./backend/logs:/app/logs
      - ./backend/backups:/app/backups
    depends_on:
      mongodb:
        condition: service_healthy
      redis:
        condition: service_started
    networks:
      - tsehay-network
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:5000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  # MongoDB Database
  mongodb:
    image: mongo:6.0
    container_name: tsehay-mongodb
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_ROOT_USER}
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_ROOT_PASSWORD}
      MONGO_INITDB_DATABASE: tsehay_insurance_prod
    volumes:
      - mongodb_data:/data/db
      - ./mongodb/init:/docker-entrypoint-initdb.d:ro
      - ./mongodb/backup:/backup
    networks:
      - tsehay-network
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "mongosh", "--eval", "db.adminCommand('ping')"]
      interval: 30s
      timeout: 10s
      retries: 3

  # Redis Cache
  redis:
    image: redis:7.0-alpine
    container_name: tsehay-redis
    command: redis-server --appendonly yes --requirepass ${REDIS_PASSWORD}
    volumes:
      - redis_data:/data
    networks:
      - tsehay-network
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "redis-cli", "--raw", "incr", "ping"]
      interval: 30s
      timeout: 10s
      retries: 3

  # Background Job Processor
  worker:
    build:
      context: ./backend
      dockerfile: Dockerfile.worker
    container_name: tsehay-worker
    env_file:
      - .env.production
    depends_on:
      - mongodb
      - redis
    networks:
      - tsehay-network
    restart: unless-stopped

  # Monitoring & Logging
  monitoring:
    image: prom/prometheus:latest
    container_name: tsehay-monitoring
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - monitoring_data:/prometheus
    networks:
      - tsehay-network
    restart: unless-stopped

volumes:
  mongodb_data:
    driver: local
  redis_data:
    driver: local
  monitoring_data:
    driver: local

networks:
  tsehay-network:
    driver: bridge
```

## Advanced Configuration

### Nginx Configuration

Create `nginx/nginx.conf`:

```nginx
events {
    worker_connections 1024;
}

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    # Logging
    log_format main '$remote_addr - $remote_user [$time_local] "$request" '
                    '$status $body_bytes_sent "$http_referer" '
                    '"$http_user_agent" "$http_x_forwarded_for"';

    access_log /var/log/nginx/access.log main;
    error_log /var/log/nginx/error.log warn;

    # Performance
    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 65;
    types_hash_max_size 2048;
    client_max_body_size 100M;

    # Gzip compression
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_types
        text/plain
        text/css
        text/xml
        text/javascript
        application/javascript
        application/xml+rss
        application/json;

    # Rate limiting
    limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
    limit_req_zone $binary_remote_addr zone=auth:10m rate=5r/m;

    upstream backend {
        least_conn;
        server backend:5000;
    }

    upstream frontend {
        server frontend:80;
    }

    server {
        listen 80;
        server_name your-domain.com www.your-domain.com;

        # Redirect HTTP to HTTPS
        return 301 https://$server_name$request_uri;
    }

    server {
        listen 443 ssl http2;
        server_name your-domain.com www.your-domain.com;

        # SSL Configuration
        ssl_certificate /etc/nginx/ssl/cert.pem;
        ssl_certificate_key /etc/nginx/ssl/key.pem;
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_ciphers ECDHE-RSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384;
        ssl_prefer_server_ciphers off;

        # Security headers
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-XSS-Protection "1; mode=block" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "no-referrer-when-downgrade" always;
        add_header Content-Security-Policy "default-src 'self' http: https: data: blob: 'unsafe-inline'" always;

        # API endpoints
        location /api/ {
            limit_req zone=api burst=20 nodelay;

            proxy_pass http://backend;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_cache_bypass $http_upgrade;
            proxy_read_timeout 86400;
        }

        # Frontend application
        location / {
            proxy_pass http://frontend;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;

            # Cache static assets
            location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
                expires 1y;
                add_header Cache-Control "public, immutable";
            }
        }

        # Health check endpoint
        location /health {
            access_log off;
            return 200 "healthy\n";
            add_header Content-Type text/plain;
        }
    }
}
```

### Database Initialization

Create `mongodb/init/init.js`:

```javascript
// Database initialization script
db = db.getSiblingDB('tsehay_insurance_prod');

// Create collections with indexes
db.createCollection('users');
db.createCollection('policies');
db.createCollection('claims');
db.createCollection('payments');
db.createCollection('audit_logs');

// Create indexes for performance
db.users.createIndex({ "email": 1 }, { unique: true });
db.users.createIndex({ "phone": 1 });
db.users.createIndex({ "role": 1 });
db.users.createIndex({ "isActive": 1 });

db.policies.createIndex({ "policyNumber": 1 }, { unique: true });
db.policies.createIndex({ "customerId": 1 });
db.policies.createIndex({ "agentId": 1 });
db.policies.createIndex({ "status": 1 });
db.policies.createIndex({ "createdAt": -1 });

db.claims.createIndex({ "claimNumber": 1 }, { unique: true });
db.claims.createIndex({ "policyId": 1 });
db.claims.createIndex({ "customerId": 1 });
db.claims.createIndex({ "status": 1 });
db.claims.createIndex({ "createdAt": -1 });

db.payments.createIndex({ "transactionId": 1 }, { unique: true });
db.payments.createIndex({ "userId": 1 });
db.payments.createIndex({ "policyId": 1 });
db.payments.createIndex({ "status": 1 });
db.payments.createIndex({ "createdAt": -1 });

db.audit_logs.createIndex({ "userId": 1 });
db.audit_logs.createIndex({ "action": 1 });
db.audit_logs.createIndex({ "resource": 1 });
db.audit_logs.createIndex({ "createdAt": -1 });
db.audit_logs.createIndex({ "level": 1 });

// Create admin user
db.users.insertOne({
  fullName: "System Administrator",
  email: "admin@tsehay-insurance.com",
  password: "$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LE0KdT8vQ5VzQyVQ", // Change this!
  role: "admin",
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date()
});

print("Database initialized successfully");
```

## Scaling and High Availability

### Horizontal Scaling

```bash
# Scale backend services
docker-compose up -d --scale backend=3

# Scale database read replicas
docker-compose -f docker-compose.scaled.yml up -d

# Use load balancer
docker-compose -f docker-compose.lb.yml up -d
```

### Database Clustering

Create `docker-compose.scaled.yml`:

```yaml
version: '3.8'

services:
  # MongoDB Sharded Cluster
  mongodb-config:
    image: mongo:6.0
    command: mongod --configsvr --replSet configReplSet --dbpath /data/db
    volumes:
      - mongodb_config_data:/data/db
    networks:
      - tsehay-network

  mongodb-shard1:
    image: mongo:6.0
    command: mongod --shardsvr --replSet shard1ReplSet --dbpath /data/db
    volumes:
      - mongodb_shard1_data:/data/db
    networks:
      - tsehay-network

  mongodb-router:
    image: mongo:6.0
    command: mongos --configdb configReplSet/mongodb-config:27019
    depends_on:
      - mongodb-config
      - mongodb-shard1
    networks:
      - tsehay-network

  # Redis Cluster
  redis-cluster:
    image: redis:7.0-alpine
    command: redis-server --cluster-enabled yes --cluster-config-file /data/nodes.conf --cluster-node-timeout 5000
    volumes:
      - redis_cluster_data:/data
    networks:
      - tsehay-network

volumes:
  mongodb_config_data:
  mongodb_shard1_data:
  redis_cluster_data:

networks:
  tsehay-network:
    external: true
```

## Monitoring and Observability

### Prometheus Configuration

Create `monitoring/prometheus.yml`:

```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

rule_files:
  - "alert_rules.yml"

alerting:
  alertmanagers:
    - static_configs:
        - targets:
          - alertmanager:9093

scrape_configs:
  - job_name: 'tsehay-backend'
    static_configs:
      - targets: ['backend:5000']
    metrics_path: '/metrics'
    scrape_interval: 5s

  - job_name: 'tsehay-frontend'
    static_configs:
      - targets: ['frontend:80']
    metrics_path: '/metrics'
    scrape_interval: 30s

  - job_name: 'mongodb'
    static_configs:
      - targets: ['mongodb:27017']
    scrape_interval: 30s

  - job_name: 'redis'
    static_configs:
      - targets: ['redis:6379']
    scrape_interval: 30s

  - job_name: 'nginx'
    static_configs:
      - targets: ['nginx:80']
    scrape_interval: 30s
```

### Grafana Dashboards

Create `monitoring/dashboards/tsehay-dashboard.json`:

```json
{
  "dashboard": {
    "title": "Tsehay Insurance Portal",
    "tags": ["tsehay", "insurance"],
    "timezone": "Africa/Addis_Ababa",
    "panels": [
      {
        "title": "API Response Time",
        "type": "graph",
        "targets": [
          {
            "expr": "histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{job=\"tsehay-backend\"}[5m]))",
            "legendFormat": "95th percentile"
          }
        ]
      },
      {
        "title": "Active Users",
        "type": "singlestat",
        "targets": [
          {
            "expr": "sum(active_users)",
            "legendFormat": "Active Users"
          }
        ]
      }
    ]
  }
}
```

## Backup and Recovery

### Automated Backups

Create `scripts/backup.sh`:

```bash
#!/bin/bash

# Database backup
BACKUP_DIR="/opt/tsehay/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# MongoDB backup
docker-compose exec mongodb mongodump \
  --db tsehay_insurance_prod \
  --out /backup/${TIMESTAMP}

# File storage backup
tar -czf ${BACKUP_DIR}/uploads_${TIMESTAMP}.tar.gz /opt/tsehay/uploads

# Upload to cloud storage
aws s3 cp ${BACKUP_DIR}/ s3://tsehay-backups/ --recursive

# Cleanup old backups (keep last 30 days)
find ${BACKUP_DIR} -name "*.tar.gz" -mtime +30 -delete
find ${BACKUP_DIR} -name "*_dump" -mtime +30 -delete

echo "Backup completed: ${TIMESTAMP}"
```

### Disaster Recovery

Create `scripts/recovery.sh`:

```bash
#!/bin/bash

# Stop application
docker-compose down

# Restore database
docker-compose exec mongodb mongorestore \
  --db tsehay_insurance_prod \
  /backup/latest_backup

# Restore file storage
tar -xzf /opt/tsehay/backups/uploads_latest.tar.gz -C /

# Start application
docker-compose up -d

# Verify restoration
curl https://your-domain.com/api/health

echo "Recovery completed"
```

## Security Hardening

### Docker Security

```yaml
# Security-optimized docker-compose.yml
services:
  backend:
    security_opt:
      - no-new-privileges:true
    read_only: true
    tmpfs:
      - /tmp
      - /app/logs
    user: node:node
    cap_drop:
      - ALL
    cap_add:
      - NET_BIND_SERVICE

  mongodb:
    user: mongodb:mongodb
    security_opt:
      - no-new-privileges:true
    read_only: true
    tmpfs:
      - /tmp
```

### Network Security

```bash
# Firewall rules
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80
ufw allow 443
ufw --force enable

# Fail2Ban configuration
apt install fail2ban
cp /etc/fail2ban/jail.conf /etc/fail2ban/jail.local
systemctl enable fail2ban
systemctl start fail2ban
```

## Performance Optimization

### Application Optimization

```javascript
// Backend optimization
import compression from 'compression';
import helmet from 'helmet';

app.use(compression());
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}));
```

### Database Optimization

```javascript
// Connection optimization
const mongoose = require('mongoose');

mongoose.connect(process.env.MONGODB_URI, {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  bufferCommands: false,
  bufferMaxEntries: 0,
  useNewUrlParser: true,
  useUnifiedTopology: true,
});
```

### CDN Integration

```javascript
// CloudFront/S3 integration for static assets
const AWS = require('aws-sdk');

const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION
});

// Upload to S3
const uploadToS3 = (fileName, fileContent) => {
  const params = {
    Bucket: process.env.S3_BUCKET,
    Key: fileName,
    Body: fileContent,
    ACL: 'public-read'
  };

  return s3.upload(params).promise();
};
```

## Troubleshooting

### Common Issues

#### Container Won't Start
```bash
# Check logs
docker-compose logs <service-name>

# Check resource usage
docker stats

# Verify environment variables
docker-compose exec <service> env
```

#### Database Connection Issues
```bash
# Test database connection
docker-compose exec backend npm run db:test

# Check MongoDB logs
docker-compose logs mongodb

# Verify connection string
docker-compose exec backend printenv | grep MONGO
```

#### High Memory Usage
```bash
# Check memory usage
docker stats

# Restart services
docker-compose restart

# Add memory limits
services:
  backend:
    deploy:
      resources:
        limits:
          memory: 1G
        reservations:
          memory: 512M
```

#### SSL Certificate Issues
```bash
# Test SSL configuration
openssl s_client -connect your-domain.com:443 -servername your-domain.com

# Check nginx configuration
docker-compose exec nginx nginx -t

# Reload nginx
docker-compose exec nginx nginx -s reload
```

## Maintenance Tasks

### Regular Updates

```bash
# Update Docker images
docker-compose pull

# Update application
git pull origin main
docker-compose build --no-cache
docker-compose up -d

# Update SSL certificates
certbot renew
docker-compose exec nginx nginx -s reload
```

### Log Rotation

```bash
# Configure logrotate
cat > /etc/logrotate.d/tsehay << EOF
/opt/tsehay/logs/*.log {
    daily
    missingok
    rotate 52
    compress
    delaycompress
    notifempty
    create 644 node node
    postrotate
        docker-compose restart backend
    endscript
}
EOF
```

### Health Monitoring

```bash
# Health check script
#!/bin/bash

# Check API health
if curl -f https://your-domain.com/api/health > /dev/null 2>&1; then
    echo "API is healthy"
else
    echo "API is unhealthy"
    # Send alert
fi

# Check database
if docker-compose exec -T mongodb mongo --eval "db.stats()" > /dev/null 2>&1; then
    echo "Database is healthy"
else
    echo "Database is unhealthy"
    # Send alert
fi
```

## Support and Resources

### Documentation Links
- [Docker Documentation](https://docs.docker.com/)
- [MongoDB Docker Guide](https://hub.docker.com/_/mongo)
- [Nginx Docker Guide](https://hub.docker.com/_/nginx)
- [Redis Docker Guide](https://hub.docker.com/_/redis)

### Monitoring Tools
- [Prometheus](https://prometheus.io/)
- [Grafana](https://grafana.com/)
- [ELK Stack](https://www.elastic.co/elastic-stack)
- [Sentry](https://sentry.io/)

### Backup Solutions
- [AWS S3](https://aws.amazon.com/s3/)
- [Google Cloud Storage](https://cloud.google.com/storage)
- [Azure Blob Storage](https://azure.microsoft.com/en-us/services/storage/blobs/)

---

For additional support, contact the DevOps team at devops@tsehay-insurance.com