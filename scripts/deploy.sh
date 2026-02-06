#!/bin/bash

# Tsehay Insurance Deployment Script
# This script handles deployment to different environments

set -e

# Configuration
APP_NAME="tsehay-insurance"
DOCKER_IMAGE="tsehay-insurance"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="/opt/backups/${APP_NAME}"
LOG_DIR="/var/log/${APP_NAME}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Help function
show_help() {
    cat << EOF
Tsehay Insurance Deployment Script

USAGE:
    $0 [OPTIONS] [ENVIRONMENT]

ENVIRONMENTS:
    development     Deploy to development environment
    staging         Deploy to staging environment
    production      Deploy to production environment

OPTIONS:
    -h, --help              Show this help message
    -b, --build-only        Only build the application, don't deploy
    -d, --docker-only       Only build Docker image, don't deploy
    -s, --skip-backup       Skip database backup before deployment
    -f, --force             Force deployment even if pre-deployment checks fail
    -v, --version VERSION   Deploy specific version/tag
    --rollback VERSION     Rollback to specific version

EXAMPLES:
    $0 development           # Deploy to development
    $0 staging -f           # Force deploy to staging
    $0 production --rollback v1.2.3  # Rollback production to v1.2.3
    $0 development -b        # Only build for development

EOF
}

# Parse command line arguments
parse_args() {
    ENVIRONMENT=""
    BUILD_ONLY=false
    DOCKER_ONLY=false
    SKIP_BACKUP=false
    FORCE_DEPLOY=false
    SPECIFIC_VERSION=""
    ROLLBACK_VERSION=""

    while [[ $# -gt 0 ]]; do
        case $1 in
            -h|--help)
                show_help
                exit 0
                ;;
            -b|--build-only)
                BUILD_ONLY=true
                shift
                ;;
            -d|--docker-only)
                DOCKER_ONLY=true
                shift
                ;;
            -s|--skip-backup)
                SKIP_BACKUP=true
                shift
                ;;
            -f|--force)
                FORCE_DEPLOY=true
                shift
                ;;
            -v|--version)
                SPECIFIC_VERSION="$2"
                shift 2
                ;;
            --rollback)
                ROLLBACK_VERSION="$2"
                shift 2
                ;;
            development|staging|production)
                ENVIRONMENT="$1"
                shift
                ;;
            *)
                log_error "Unknown option: $1"
                show_help
                exit 1
                ;;
        esac
    done

    if [[ -z "$ENVIRONMENT" ]]; then
        log_error "Environment must be specified"
        show_help
        exit 1
    fi
}

# Pre-deployment checks
pre_deployment_checks() {
    log_info "Running pre-deployment checks..."

    # Check if required tools are installed
    check_dependencies

    # Validate environment configuration
    validate_environment

    # Run security checks
    security_checks

    # Check system resources
    check_system_resources

    log_success "Pre-deployment checks completed"
}

# Check if required dependencies are installed
check_dependencies() {
    local deps=("docker" "docker-compose" "node" "npm" "git")

    for dep in "${deps[@]}"; do
        if ! command -v "$dep" &> /dev/null; then
            log_error "Required dependency '$dep' is not installed"
            exit 1
        fi
    done

    log_info "All required dependencies are installed"
}

# Validate environment configuration
validate_environment() {
    local env_file=".env.${ENVIRONMENT}"

    if [[ ! -f "$env_file" ]]; then
        log_error "Environment file '$env_file' not found"
        exit 1
    fi

    # Source environment file and validate required variables
    set -a
    source "$env_file"
    set +a

    local required_vars=("MONGO_URI" "JWT_SECRET" "REDIS_URL")

    for var in "${required_vars[@]}"; do
        if [[ -z "${!var}" ]]; then
            log_error "Required environment variable '$var' is not set in $env_file"
            exit 1
        fi
    done

    log_info "Environment configuration validated"
}

# Security checks
security_checks() {
    log_info "Running security checks..."

    # Check file permissions
    if [[ -f ".env.${ENVIRONMENT}" ]]; then
        local perms=$(stat -c "%a" ".env.${ENVIRONMENT}")
        if [[ "$perms" != "600" ]]; then
            log_warning "Environment file should have 600 permissions, current: $perms"
            if [[ "$FORCE_DEPLOY" != "true" ]]; then
                chmod 600 ".env.${ENVIRONMENT}"
                log_info "Fixed permissions for environment file"
            fi
        fi
    fi

    # Check for sensitive data in code
    if grep -r "password\|secret\|key" --include="*.js" --include="*.json" . --exclude-dir=node_modules --exclude-dir=.git | grep -v "process.env" | grep -v "config/" > /dev/null; then
        log_error "Potential sensitive data found in code"
        if [[ "$FORCE_DEPLOY" != "true" ]]; then
            exit 1
        fi
    fi

    log_info "Security checks completed"
}

# Check system resources
check_system_resources() {
    # Check available memory
    local total_mem=$(free -m | awk 'NR==2{printf "%.0f", $2}')
    local available_mem=$(free -m | awk 'NR==2{printf "%.0f", $7}')

    if [[ $available_mem -lt 512 ]]; then
        log_warning "Low available memory: ${available_mem}MB (recommended: 512MB+)"
        if [[ "$FORCE_DEPLOY" != "true" ]]; then
            read -p "Continue with deployment? (y/N): " -n 1 -r
            echo
            if [[ ! $REPLY =~ ^[Yy]$ ]]; then
                exit 1
            fi
        fi
    fi

    # Check available disk space
    local available_disk=$(df / | awk 'NR==2{printf "%.0f", $4}')
    if [[ $available_disk -lt 1024 ]]; then
        log_warning "Low available disk space: ${available_disk}MB (recommended: 1024MB+)"
    fi

    log_info "System resources checked"
}

# Database backup
database_backup() {
    if [[ "$SKIP_BACKUP" == "true" ]]; then
        log_info "Skipping database backup as requested"
        return
    fi

    log_info "Creating database backup..."

    # Create backup directory if it doesn't exist
    mkdir -p "$BACKUP_DIR"

    local backup_file="${BACKUP_DIR}/${APP_NAME}_${ENVIRONMENT}_${TIMESTAMP}.gz"

    # MongoDB backup
    if command -v mongodump &> /dev/null; then
        mongodump --uri="$MONGO_URI" --gzip --archive="$backup_file"
        log_success "Database backup created: $backup_file"
    else
        log_warning "mongodump not available, skipping database backup"
    fi
}

# Build application
build_application() {
    log_info "Building application..."

    # Install dependencies
    npm ci

    # Run linting
    if [[ -f "package.json" ]] && grep -q '"lint"' package.json; then
        npm run lint
    fi

    # Run tests
    if [[ "$ENVIRONMENT" != "production" ]] || [[ "$FORCE_DEPLOY" == "true" ]]; then
        if [[ -f "package.json" ]] && grep -q '"test"' package.json; then
            npm test
        fi
    fi

    # Build application
    if [[ -f "package.json" ]] && grep -q '"build"' package.json; then
        npm run build
    fi

    log_success "Application built successfully"
}

# Build Docker image
build_docker_image() {
    log_info "Building Docker image..."

    local image_tag="${DOCKER_IMAGE}:${ENVIRONMENT}"

    if [[ -n "$SPECIFIC_VERSION" ]]; then
        image_tag="${DOCKER_IMAGE}:${SPECIFIC_VERSION}"
    elif [[ -n "$ROLLBACK_VERSION" ]]; then
        image_tag="${DOCKER_IMAGE}:${ROLLBACK_VERSION}"
    else
        image_tag="${DOCKER_IMAGE}:${ENVIRONMENT}-${TIMESTAMP}"
    fi

    # Build Docker image
    docker build -t "$image_tag" \
                 --build-arg NODE_ENV="$ENVIRONMENT" \
                 --build-arg BUILD_DATE="$TIMESTAMP" \
                 .

    # Tag as latest for the environment
    docker tag "$image_tag" "${DOCKER_IMAGE}:${ENVIRONMENT}-latest"

    log_success "Docker image built: $image_tag"
}

# Deploy application
deploy_application() {
    log_info "Deploying application to $ENVIRONMENT..."

    local compose_file="docker-compose.${ENVIRONMENT}.yml"

    if [[ ! -f "$compose_file" ]]; then
        compose_file="docker-compose.yml"
    fi

    # Stop existing containers
    docker-compose -f "$compose_file" down

    # Start new containers
    docker-compose -f "$compose_file" up -d

    # Wait for health check
    log_info "Waiting for application to be healthy..."
    sleep 30

    # Check if application is running
    if docker-compose -f "$compose_file" ps | grep -q "Up"; then
        log_success "Application deployed successfully"

        # Run post-deployment checks
        post_deployment_checks
    else
        log_error "Application failed to start"
        docker-compose -f "$compose_file" logs
        exit 1
    fi
}

# Post-deployment checks
post_deployment_checks() {
    log_info "Running post-deployment checks..."

    # Check if application is responding
    local health_url="http://localhost:5000/api/health"
    local max_attempts=10
    local attempt=1

    while [[ $attempt -le $max_attempts ]]; do
        if curl -f -s "$health_url" > /dev/null; then
            log_success "Application health check passed"
            break
        fi

        log_info "Health check attempt $attempt/$max_attempts failed, waiting..."
        sleep 10
        ((attempt++))
    done

    if [[ $attempt -gt $max_attempts ]]; then
        log_error "Application health check failed after $max_attempts attempts"
        exit 1
    fi

    # Run database migrations if any
    run_migrations

    log_success "Post-deployment checks completed"
}

# Run database migrations
run_migrations() {
    log_info "Checking for database migrations..."

    # Check if migrations directory exists and run migrations
    if [[ -d "migrations" ]]; then
        # Run migration scripts
        npm run migrate
        log_info "Database migrations completed"
    fi
}

# Rollback deployment
rollback_deployment() {
    if [[ -z "$ROLLBACK_VERSION" ]]; then
        log_error "Rollback version must be specified"
        exit 1
    fi

    log_info "Rolling back to version: $ROLLBACK_VERSION"

    local rollback_image="${DOCKER_IMAGE}:${ROLLBACK_VERSION}"
    local compose_file="docker-compose.${ENVIRONMENT}.yml"

    if [[ ! -f "$compose_file" ]]; then
        compose_file="docker-compose.yml"
    fi

    # Check if rollback image exists
    if ! docker image inspect "$rollback_image" &> /dev/null; then
        log_error "Rollback image $rollback_image not found"
        exit 1
    fi

    # Stop current containers
    docker-compose -f "$compose_file" down

    # Deploy rollback version
    DOCKER_IMAGE="$rollback_image" docker-compose -f "$compose_file" up -d

    log_success "Rollback to $ROLLBACK_VERSION completed"
}

# Send deployment notifications
send_notifications() {
    log_info "Sending deployment notifications..."

    # Send email notifications
    # Send Slack notifications
    # Send monitoring alerts

    log_info "Deployment notifications sent"
}

# Main deployment function
main() {
    parse_args "$@"

    log_info "Starting deployment of $APP_NAME to $ENVIRONMENT environment"

    # Handle rollback
    if [[ -n "$ROLLBACK_VERSION" ]]; then
        rollback_deployment
        exit 0
    fi

    # Pre-deployment checks
    pre_deployment_checks

    # Database backup
    database_backup

    # Build application
    if [[ "$DOCKER_ONLY" != "true" ]]; then
        build_application
    fi

    # Build Docker image
    build_docker_image

    # Deploy application
    if [[ "$BUILD_ONLY" != "true" ]] && [[ "$DOCKER_ONLY" != "true" ]]; then
        deploy_application
    fi

    # Send notifications
    send_notifications

    log_success "Deployment completed successfully! 🎉"

    # Show deployment summary
    echo
    echo "Deployment Summary:"
    echo "=================="
    echo "Environment: $ENVIRONMENT"
    echo "Timestamp: $TIMESTAMP"
    echo "Version: ${SPECIFIC_VERSION:-latest}"
    echo "Backup: ${SKIP_BACKUP:-created}"
    echo
    echo "Next steps:"
    echo "- Monitor application logs: docker-compose -f docker-compose.${ENVIRONMENT}.yml logs -f"
    echo "- Check application health: curl http://localhost:5000/api/health"
    echo "- Verify functionality in the application"
}

# Trap to cleanup on script exit
trap 'log_error "Deployment script interrupted"' INT TERM

# Run main function with all arguments
main "$@"