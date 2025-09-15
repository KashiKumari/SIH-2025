# Civic Reporting Platform - Admin Dashboard

A React-based administrative dashboard for municipal staff to manage civic reports, track performance, and coordinate responses to citizen-submitted issues.

## Features

- 📊 **Real-time Dashboard** - Live metrics and report status updates
- 🗺️ **Interactive Maps** - Leaflet-based mapping with report locations
- 📋 **Report Management** - Full CRUD operations with filtering and search
- 👥 **User Management** - Admin controls for users and permissions
- 📈 **Analytics & Reporting** - Charts and performance metrics
- 🏢 **Department Management** - Organize municipal departments
- 🏷️ **Category Management** - Organize report types and routing
- 🔔 **Real-time Notifications** - Socket.io integration for live updates
- 📱 **Responsive Design** - Works on desktop, tablet, and mobile

## Tech Stack

- **Frontend**: React 18 with functional components and hooks
- **UI Framework**: Material-UI (MUI) v5
- **State Management**: React Context API
- **Routing**: React Router v6
- **HTTP Client**: Axios with interceptors
- **Maps**: React Leaflet
- **Charts**: Recharts
- **Real-time**: Socket.io Client
- **Build Tool**: Create React App

## Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Backend API running (see backend README)

### Installation

1. **Install dependencies**
```bash
cd frontend
npm install
```

2. **Environment Setup**
```bash
# Create environment file
cp .env.example .env.local

# Configure API URL
echo "REACT_APP_API_URL=http://localhost:5000/api" > .env.local
```

3. **Start development server**
```bash
npm start
```

The dashboard will be available at `http://localhost:3000`

## Environment Variables

Create a `.env.local` file with:

```env
# Backend API URL
REACT_APP_API_URL=http://localhost:5000/api

# WebSocket URL (optional, defaults to API URL)
REACT_APP_WS_URL=http://localhost:5000

# Map configuration
REACT_APP_MAP_CENTER_LAT=40.7128
REACT_APP_MAP_CENTER_LNG=-74.0060
REACT_APP_MAP_DEFAULT_ZOOM=12

# App configuration
REACT_APP_APP_NAME=Civic Reporting Dashboard
```

## Available Scripts

```bash
# Start development server
npm start

# Build for production
npm run build

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Eject from Create React App (irreversible)
npm run eject
```

## Project Structure

```
src/
├── components/          # Reusable UI components
│   ├── Layout/         # Main layout with sidebar/header
│   ├── Map/           # Map components
│   ├── Charts/        # Chart components
│   └── ...
├── pages/             # Route components
│   ├── Dashboard/     # Main dashboard
│   ├── Reports/       # Report management
│   ├── Analytics/     # Analytics page
│   └── ...
├── contexts/          # React contexts
│   ├── AuthContext/   # Authentication state
│   └── SocketContext/ # WebSocket connection
├── services/          # API services
│   └── api.js         # Axios configuration and endpoints
├── utils/             # Utility functions
├── App.js             # Main app component
└── index.js           # Entry point
```

## Key Components

### Dashboard
- Real-time metrics overview
- Recent reports summary
- Status distribution charts
- Quick actions for admins

### Reports Management
- Filterable/sortable data grid
- Status update workflow
- Bulk operations
- Export functionality
- Map view with clustering

### Analytics
- Performance metrics by department
- Response time analysis
- Trend analysis with charts
- Custom date range filtering

### User Management
- User list with role management
- Permission controls
- Activity tracking

## Authentication

The app uses JWT-based authentication:

1. Login redirects to `/login` page
2. Successful auth stores tokens in localStorage
3. API requests include Bearer token
4. Automatic token refresh on expiry
5. Logout clears tokens and redirects

Protected routes require authentication and appropriate roles.

## Real-time Features

WebSocket integration provides:

- Live report status updates
- New report notifications
- Dashboard metric refreshing
- Department-specific alerts

Connection management:
```javascript
// Auto-reconnection on disconnect
// Room-based subscriptions
// Error handling and fallbacks
```

## API Integration

All API calls are centralized in `src/services/api.js`:

```javascript
// Automatic token injection
// Error handling and retry logic
// Request/response interceptors
// Consistent response format handling
```

## Styling and Theming

Uses Material-UI's theming system:

- Custom color palette
- Responsive breakpoints
- Dark/light mode support (configurable)
- Consistent component styling

Override theme in `src/App.js`:
```javascript
const theme = createTheme({
  palette: {
    primary: { main: '#1976d2' },
    secondary: { main: '#dc004e' },
  }
});
```

## Maps Integration

React Leaflet for mapping features:

- Report location visualization
- Interactive markers with popups
- Clustering for performance
- Custom marker icons by category
- Geographic filtering

## Charts and Analytics

Recharts for data visualization:

- Bar charts for status distribution
- Line charts for trends
- Pie charts for category breakdown
- Responsive charts that adapt to container

## Performance Optimizations

- React.memo for expensive components
- useMemo/useCallback for expensive computations
- Lazy loading for routes
- Image optimization
- Bundle splitting

## Deployment

### Development
```bash
npm start
# Runs on http://localhost:3000
```

### Production Build
```bash
npm run build
# Creates optimized build in 'build' folder
```

### Deployment Options

**Static Hosting** (Netlify, Vercel, S3):
```bash
npm run build
# Upload 'build' folder contents
```

**Docker**:
```dockerfile
FROM nginx:alpine
COPY build/ /usr/share/nginx/html/
```

**Traditional Server**:
```bash
# Build and serve with nginx/apache
npm run build
# Configure web server to serve build folder
```

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)
- Mobile browsers (iOS Safari, Android Chrome)

## Security Considerations

- All API calls use HTTPS in production
- JWT tokens stored in localStorage (consider httpOnly cookies)
- Input validation on forms
- XSS protection via React's built-in sanitization
- CSRF protection via same-origin policy

## Contributing

1. Follow the existing code structure
2. Use functional components with hooks
3. Write tests for new features
4. Follow Material-UI design patterns
5. Update documentation for new features

## Testing

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm run test:watch
```

Test structure:
- Unit tests for utilities
- Component tests with React Testing Library
- Integration tests for API calls
- E2E tests with Cypress (optional)

## Troubleshooting

**Common Issues:**

1. **CORS errors**: Ensure backend CORS is configured for frontend URL
2. **WebSocket connection fails**: Check firewall settings and URL
3. **Map not loading**: Verify Leaflet CSS is included
4. **Build fails**: Clear node_modules and reinstall dependencies

**Debug Mode:**
```bash
# Enable detailed webpack output
npm start --verbose

# Debug service worker (if using PWA features)
# Check browser dev tools -> Application -> Service Workers
```

## License

MIT License - see LICENSE file for details