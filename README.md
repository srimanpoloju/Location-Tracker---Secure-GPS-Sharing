# 📍 Location Tracker - Secure GPS Sharing

A comprehensive web application that allows users to share their live GPS location with approved contacts only, featuring phone number authentication, real-time tracking, and interactive map visualization.

## 🚀 Features

### 🔐 Authentication System
- **Phone Number Login**: Secure authentication using phone numbers
- **OTP Verification**: 6-digit OTP codes for verification
- **Rate Limiting**: Prevents OTP spam with built-in rate limiting
- **Session Management**: Persistent login sessions with local storage

### 📍 Location Services
- **GPS Permission Handling**: Automatic location permission requests
- **Real-time Tracking**: Continuous GPS location updates
- **Accuracy Display**: Shows location accuracy in meters
- **Background Updates**: Location continues updating when sharing is enabled

### 🗺️ Interactive Map
- **Leaflet Integration**: OpenStreetMap-based interactive map
- **Custom Markers**: Animated user and contact location markers
- **Real-time Updates**: Live location updates on the map
- **Popup Information**: Detailed location info in map popups
- **Zoom Controls**: User-friendly map navigation

### 👥 Contact Management
- **Add/Remove Contacts**: Easy contact management interface
- **Permission Control**: Share location only with approved contacts
- **Contact Status**: Real-time online/offline status indicators
- **Last Seen Tracking**: Shows when contacts were last active

### 🔒 Security & Privacy
- **Permission-based Sharing**: Location only shared with explicitly approved contacts
- **No Public Location**: Location never exposed to unauthorized users
- **Secure Communication**: WebSocket connections for real-time updates
- **Data Privacy**: User data stored locally and securely

## 🛠️ Technology Stack

### Frontend
- **HTML5**: Modern semantic markup
- **CSS3**: Responsive design with animations
- **JavaScript (ES6+)**: Modular architecture with classes
- **Leaflet Maps**: Free and open-source mapping library
- **Socket.io Client**: Real-time communication

### Backend
- **Node.js**: Server runtime
- **Express.js**: Web application framework
- **Socket.io**: WebSocket server for real-time features
- **SQLite3**: Lightweight database for data storage
- **CORS**: Cross-origin resource sharing

### Key Libraries
- `express`: Web server framework
- `socket.io`: Real-time bidirectional communication
- `sqlite3`: Database operations
- `bcrypt`: Password hashing (for future features)
- `uuid`: Unique identifier generation

## 📁 Project Structure

```
/Users/sriman/Location Tracker/
├── index.html          # Main HTML file
├── styles.css          # CSS styles and responsive design
├── app.js             # Main application logic
├── map.js             # Map integration and display
├── server.js          # Backend server and API
├── package.json       # Node.js dependencies
└── README.md          # Project documentation
```

## 🚀 Quick Start

### Prerequisites
- Node.js (v14 or higher)
- npm (comes with Node.js)
- Modern web browser with GPS support

### Installation & Setup

1. **Install Dependencies**
   ```bash
   cd /Users/sriman/Location Tracker
   npm install
   ```

2. **Start the Server**
   ```bash
   npm run dev
   ```
   The server will start on `http://localhost:3001` and will automatically restart on file changes.

3. **Open the Application**
   - Open `index.html` in your web browser
   - Or serve it through a local web server for full functionality

## 📱 Usage Guide

### 1. **Login Process**
1. Enter your phone number (e.g., `+1234567890`)
2. Click "Send OTP" 
3. Enter the 6-digit OTP code (shown in console/notifications for demo)
4. You'll be automatically logged in

### 2. **Enable Location Sharing**
1. Go to your dashboard
2. Click "Enable Location" to grant GPS permission
3. Toggle "Share my location" to start sharing
4. Your location will now be available to approved contacts

### 3. **Manage Contacts**
1. Add contacts by entering their phone numbers
2. Contacts must also have the app and grant you permission
3. View contact locations if they are sharing with you
4. Remove contacts to stop location sharing

### 4. **View Locations**
1. Click "View Location" on any approved contact
2. The map will show their current location
3. Location updates in real-time as they move
4. View accuracy and last updated time

## 🔧 Configuration

### Server Configuration
Edit `server.js` to modify:
- **Port**: Change `PORT` constant (default: 3001)
- **Database**: SQLite database file location
- **CORS**: Allowed origins for API requests

### Frontend Configuration
Edit JavaScript files to modify:
- **API Endpoints**: Change server URLs in API calls
- **Map Defaults**: Initial map center and zoom level
- **Update Intervals**: Location update frequency

### Environment Variables
Create a `.env` file for:
```
NODE_ENV=development
PORT=3001
DATABASE_PATH=./location_tracker.db
```

## 🌐 API Endpoints

### Authentication
- `POST /api/verify-phone` - Send OTP to phone number
- `POST /api/verify-otp` - Verify OTP and create session

### Contacts
- `GET /api/contacts/:phone` - Get user's contacts
- `POST /api/contacts` - Add new contact
- `DELETE /api/contacts/:userPhone/:contactPhone` - Remove contact

### Location
- `GET /api/location/:phone` - Get contact's location (with permission)
- `POST /api/location-permission` - Update location sharing permission

### WebSocket Events
- `user-joined` - User connects to server
- `location-update` - Broadcast location update
- `get-location` - Request contact's location
- `user-offline` - Notify when user disconnects

## 🎨 Customization

### Styling
- **Colors**: Modify CSS custom properties in `styles.css`
- **Themes**: Add dark mode or custom themes
- **Animations**: Customize map marker animations

### Features
- **Notifications**: Customize notification types and messages
- **Map Provider**: Switch to Google Maps or other providers
- **Data Storage**: Replace SQLite with PostgreSQL or MongoDB

## 🔒 Security Considerations

### Current Implementation
- OTP-based authentication (no passwords)
- Phone number validation
- Permission-based location sharing
- Rate limiting on OTP requests

### Production Recommendations
- Implement SMS service for OTP delivery
- Add HTTPS/SSL certificates
- Implement user registration and profiles
- Add location history and audit logs
- Implement data encryption at rest
- Add input validation and sanitization

## 🐛 Troubleshooting

### Common Issues

**GPS Not Working**
- Ensure browser has location permission
- Check if site is served over HTTPS (required for geolocation)
- Verify GPS is enabled on device

**OTP Not Received**
- Check browser console for demo OTP
- Verify phone number format (include country code)
- Try refreshing and requesting again

**Map Not Loading**
- Check internet connection
- Verify Leaflet CSS/JS files are loaded
- Check browser console for errors

**Contacts Not Appearing**
- Ensure both users have the app
- Verify phone numbers match exactly
- Check that contacts have granted permission

### Debug Mode
Open browser console to see:
- Generated OTP codes for testing
- Location update logs
- WebSocket connection status
- API request/response details

## 🚀 Future Enhancements

### Planned Features
- **Push Notifications**: Real-time notifications for location updates
- **Location History**: Track and visualize location history
- **Geofencing**: Set up location-based alerts
- **Group Sharing**: Share location with multiple people
- **Emergency Features**: SOS button and emergency contacts
- **Battery Optimization**: Efficient background location tracking

### Technical Improvements
- **Mobile App**: React Native or Flutter mobile versions
- **Offline Support**: Cache locations for offline viewing
- **Advanced Analytics**: Location analytics and insights
- **Third-party Integration**: Calendar, weather, traffic data

## 📄 License

MIT License - feel free to use this project for personal or commercial purposes.

## 🤝 Contributing

Contributions are welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📞 Support

For issues, questions, or feature requests:
- Check the troubleshooting section
- Review the code comments
- Open an issue on the project repository

---

**Built with ❤️ for secure location sharing**
