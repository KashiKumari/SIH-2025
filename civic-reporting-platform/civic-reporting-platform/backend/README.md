# Civic Reporting Platform - Backend API

A scalable Node.js/Express API server for the civic reporting platform, providing endpoints for citizen reports, administrative management, and real-time updates.

## Features

- 🔐 JWT-based authentication with refresh tokens
- 📋 Comprehensive report management system
- 🗄️ PostgreSQL database with Redis caching
- 📤 File upload handling with Multer
- 🔄 Real-time updates with Socket.io
- 📊 Analytics and reporting endpoints
- 🏷️ Automated report routing engine
- 🛡️ Security middleware (helmet, rate limiting)
- 📝 Comprehensive logging with Winston

## Tech Stack

- **Runtime**: Node.js (v18+)
- **Framework**: Express.js
- **Database**: PostgreSQL with Knex.js ORM
- **Cache**: Redis
- **Authentication**: JWT (jsonwebtoken)
- **File Upload**: Multer + Sharp for image processing
- **Real-time**: Socket.io
- **Logging**: Winston
- **Security**: Helmet, bcryptjs, CORS, rate limiting

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- PostgreSQL (v13 or higher)
- Redis (v6 or higher)
- npm or yarn

### Installation

1. **Install dependencies**
```bash
cd backend
npm install
```

2. **Environment Setup**
```bash
cp .env.example .env
# Edit .env file with your configuration
```

3. **Database Setup**
```bash
# Create PostgreSQL database
createdb civic_reporting

# Run migrations
npm run migrate

# (Optional) Seed sample data
npm run seed
```

4. **Start Redis**
```bash
# On macOS with Homebrew
brew services start redis

# On Ubuntu/Debian
sudo systemctl start redis-server

# Or run directly
redis-server
```

5. **Start the server**
```bash
# Development mode with nodemon
npm run dev

# Production mode
npm start
```

The API will be available at `http://localhost:5000`

## Environment Variables

Key environment variables (see `.env.example` for complete list):

```env
# Server
NODE_ENV=development
PORT=5000

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=civic_reporting

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# JWT
JWT_SECRET=your_jwt_secret_key
JWT_REFRESH_SECRET=your_refresh_secret_key

# File Upload
UPLOAD_PATH=./uploads
MAX_FILE_SIZE=50MB
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/refresh` - Refresh access token
- `GET /api/auth/profile` - Get user profile
- `POST /api/auth/logout` - Logout user

### Reports
- `GET /api/reports` - Get reports with filtering/pagination
- `POST /api/reports` - Create new report
- `GET /api/reports/:id` - Get single report
- `PATCH /api/reports/:id/status` - Update report status (admin)
- `POST /api/reports/:id/upvote` - Upvote a report

### Categories
- `GET /api/categories` - Get all categories

### Departments
- `GET /api/departments` - Get all departments

### Users
- `GET /api/users` - Get users (admin only)

### Analytics
- `GET /api/analytics/dashboard` - Dashboard metrics
- `GET /api/analytics/trending` - Trending reports
- `GET /api/analytics/departments/performance` - Department performance

## Database Schema

### Users
- Authentication and profile information
- Roles: citizen, admin, super_admin

### Reports
- Main report data with location, status, priority
- Automated routing to departments
- Status tracking with timestamps

### Categories
- Report categorization with icons and colors
- Priority levels and estimated resolution times

### Departments
- Municipal departments with contact info
- Service areas and operating hours

### Report Media
- File storage for images and videos
- Thumbnail generation and metadata

## Real-time Features

WebSocket events:
- `new_report` - New report submitted
- `report_status_updated` - Status changes
- `department_new_report` - Department-specific notifications

## Security Features

- Helmet.js for security headers
- Rate limiting (100 requests/15 minutes)
- Password hashing with bcrypt
- JWT token validation
- Input validation and sanitization
- CORS configuration

## Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm run test:watch
```

## Deployment

### Docker (Recommended)

```bash
# Build image
docker build -t civic-reporting-api .

# Run with docker-compose
docker-compose up -d
```

### Traditional Deployment

1. Set NODE_ENV=production
2. Configure production database and Redis
3. Set up reverse proxy (nginx)
4. Use PM2 for process management
5. Set up SSL certificates

### Environment-specific Commands

```bash
# Production migration
NODE_ENV=production npm run migrate

# Production start with PM2
pm2 start ecosystem.config.js
```

## Performance Considerations

- Redis caching for frequently accessed data
- Database indexing on key fields
- File upload size limits
- Connection pooling for database
- Compression middleware
- Rate limiting

## Monitoring

- Winston logging to files in production
- Health check endpoint: `/health`
- Performance metrics via analytics endpoints
- Error tracking and alerting

## Contributing

1. Fork the repository
2. Create feature branch
3. Follow existing code style
4. Add tests for new features
5. Update documentation
6. Submit pull request

## API Response Format

All endpoints return JSON in this format:

```json
{
  "success": true,
  "message": "Optional message",
  "data": {
    // Response data
  }
}
```

Error responses:
```json
{
  "success": false,
  "message": "Error description",
  "error": {
    // Additional error details (development only)
  }
}
```

## License

MIT License - see LICENSE file for details