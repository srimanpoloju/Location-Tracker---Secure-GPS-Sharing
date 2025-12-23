const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Database setup
const db = new sqlite3.Database('./location_tracker.db', (err) => {
    if (err) {
        console.error('Error opening database:', err);
    } else {
        console.log('Connected to SQLite database');
        initializeDatabase();
    }
});

// Initialize database tables
function initializeDatabase() {
    db.serialize(() => {
        // Users table
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone TEXT UNIQUE NOT NULL,
            name TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            last_seen DATETIME,
            is_online BOOLEAN DEFAULT 0
        )`);

        // Contacts table
        db.run(`CREATE TABLE IF NOT EXISTS contacts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_phone TEXT NOT NULL,
            contact_phone TEXT NOT NULL,
            contact_name TEXT,
            status TEXT DEFAULT 'active',
            added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_phone) REFERENCES users (phone),
            FOREIGN KEY (contact_phone) REFERENCES users (phone),
            UNIQUE(user_phone, contact_phone)
        )`);

        // Locations table
        db.run(`CREATE TABLE IF NOT EXISTS locations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            accuracy REAL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (phone) REFERENCES users (phone)
        )`);

        // Location permissions table
        db.run(`CREATE TABLE IF NOT EXISTS location_permissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner_phone TEXT NOT NULL,
            viewer_phone TEXT NOT NULL,
            granted BOOLEAN DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (owner_phone) REFERENCES users (phone),
            FOREIGN KEY (viewer_phone) REFERENCES users (phone),
            UNIQUE(owner_phone, viewer_phone)
        )`);

        // OTP sessions table
        db.run(`CREATE TABLE IF NOT EXISTS otp_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            phone TEXT NOT NULL,
            otp TEXT NOT NULL,
            expires_at DATETIME NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            used BOOLEAN DEFAULT 0
        )`);

        console.log('Database tables initialized');
    });
}

// Store connected users
const connectedUsers = new Map();
const userSockets = new Map();

// Routes

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Phone number verification (simulate OTP sending)
app.post('/api/verify-phone', async (req, res) => {
    try {
        const { phone } = req.body;
        
        if (!phone || !validatePhoneNumber(phone)) {
            return res.status(400).json({ error: 'Invalid phone number' });
        }

        // Generate OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        // Store OTP in database
        db.run(
            'INSERT INTO otp_sessions (phone, otp, expires_at) VALUES (?, ?, ?)',
            [phone, otp, expiresAt.toISOString()],
            function(err) {
                if (err) {
                    console.error('Error storing OTP:', err);
                    return res.status(500).json({ error: 'Failed to generate OTP' });
                }

                console.log(`🔐 OTP for ${phone}: ${otp}`);
                
                // In a real app, you would send this via SMS
                res.json({ 
                    success: true, 
                    message: 'OTP sent successfully',
                    // For demo purposes, include the OTP (remove in production)
                    otp: process.env.NODE_ENV === 'development' ? otp : undefined
                });
            }
        );
    } catch (error) {
        console.error('Error in verify-phone:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// OTP verification
app.post('/api/verify-otp', (req, res) => {
    try {
        const { phone, otp } = req.body;

        if (!phone || !otp) {
            return res.status(400).json({ error: 'Phone number and OTP are required' });
        }

        // Check OTP in database
        db.get(
            'SELECT * FROM otp_sessions WHERE phone = ? AND otp = ? AND used = 0 AND expires_at > ?',
            [phone, otp, new Date().toISOString()],
            (err, row) => {
                if (err) {
                    console.error('Error verifying OTP:', err);
                    return res.status(500).json({ error: 'Failed to verify OTP' });
                }

                if (!row) {
                    return res.status(400).json({ error: 'Invalid or expired OTP' });
                }

                // Mark OTP as used
                db.run('UPDATE otp_sessions SET used = 1 WHERE id = ?', [row.id]);

                // Create or update user
                db.run(
                    'INSERT OR REPLACE INTO users (phone, last_seen, is_online) VALUES (?, ?, 1)',
                    [phone, new Date().toISOString()],
                    function(err) {
                        if (err) {
                            console.error('Error creating/updating user:', err);
                            return res.status(500).json({ error: 'Failed to create user' });
                        }

                        const userId = this.lastID;
                        res.json({ 
                            success: true, 
                            user: { 
                                id: userId, 
                                phone: phone 
                            }
                        });
                    }
                );
            }
        );
    } catch (error) {
        console.error('Error in verify-otp:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get user contacts
app.get('/api/contacts/:phone', (req, res) => {
    try {
        const { phone } = req.params;

        db.all(
            `SELECT c.contact_phone as phone, c.contact_name as name, c.status, c.added_at,
                    u.is_online, u.last_seen
             FROM contacts c
             LEFT JOIN users u ON c.contact_phone = u.phone
             WHERE c.user_phone = ?
             ORDER BY c.added_at DESC`,
            [phone],
            (err, rows) => {
                if (err) {
                    console.error('Error fetching contacts:', err);
                    return res.status(500).json({ error: 'Failed to fetch contacts' });
                }

                // Get location sharing status for each contact
                const contactsWithStatus = rows.map(contact => ({
                    ...contact,
                    isSharing: false, // Will be updated by checking location_permissions
                    lastSeen: contact.last_seen
                }));

                // Check location permissions
                const phoneList = rows.map(c => c.phone);
                if (phoneList.length > 0) {
                    const placeholders = phoneList.map(() => '?').join(',');
                    db.all(
                        `SELECT DISTINCT owner_phone FROM location_permissions 
                         WHERE viewer_phone = ? AND granted = 1 AND owner_phone IN (${placeholders})`,
                        [phone, ...phoneList],
                        (err, permissions) => {
                            if (!err && permissions) {
                                const sharingPhones = permissions.map(p => p.owner_phone);
                                contactsWithStatus.forEach(contact => {
                                    if (sharingPhones.includes(contact.phone)) {
                                        contact.isSharing = true;
                                    }
                                });
                            }
                            res.json(contactsWithStatus);
                        }
                    );
                } else {
                    res.json(contactsWithStatus);
                }
            }
        );
    } catch (error) {
        console.error('Error in get contacts:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Add contact
app.post('/api/contacts', (req, res) => {
    try {
        const { userPhone, contactPhone } = req.body;

        if (!userPhone || !contactPhone) {
            return res.status(400).json({ error: 'User phone and contact phone are required' });
        }

        if (userPhone === contactPhone) {
            return res.status(400).json({ error: 'Cannot add yourself as a contact' });
        }

        // Create contact record
        db.run(
            'INSERT OR IGNORE INTO contacts (user_phone, contact_phone) VALUES (?, ?)',
            [userPhone, contactPhone],
            function(err) {
                if (err) {
                    console.error('Error adding contact:', err);
                    return res.status(500).json({ error: 'Failed to add contact' });
                }

                if (this.changes === 0) {
                    return res.status(400).json({ error: 'Contact already exists' });
                }

                res.json({ 
                    success: true, 
                    message: 'Contact added successfully' 
                });
            }
        );
    } catch (error) {
        console.error('Error in add contact:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Remove contact
app.delete('/api/contacts/:userPhone/:contactPhone', (req, res) => {
    try {
        const { userPhone, contactPhone } = req.params;

        db.run(
            'DELETE FROM contacts WHERE user_phone = ? AND contact_phone = ?',
            [userPhone, contactPhone],
            function(err) {
                if (err) {
                    console.error('Error removing contact:', err);
                    return res.status(500).json({ error: 'Failed to remove contact' });
                }

                if (this.changes === 0) {
                    return res.status(404).json({ error: 'Contact not found' });
                }

                res.json({ 
                    success: true, 
                    message: 'Contact removed successfully' 
                });
            }
        );
    } catch (error) {
        console.error('Error in remove contact:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get location for a contact (if permission granted)
app.get('/api/location/:phone', (req, res) => {
    try {
        const { phone } = req.params;
        const viewerPhone = req.query.viewer;

        if (!viewerPhone) {
            return res.status(400).json({ error: 'Viewer phone number is required' });
        }

        // Check if viewer has permission to see this location
        db.get(
            'SELECT * FROM location_permissions WHERE owner_phone = ? AND viewer_phone = ? AND granted = 1',
            [phone, viewerPhone],
            (err, permission) => {
                if (err) {
                    console.error('Error checking location permission:', err);
                    return res.status(500).json({ error: 'Failed to check permissions' });
                }

                if (!permission) {
                    return res.status(403).json({ error: 'Location sharing not permitted' });
                }

                // Get latest location
                db.get(
                    'SELECT * FROM locations WHERE phone = ? ORDER BY timestamp DESC LIMIT 1',
                    [phone],
                    (err, location) => {
                        if (err) {
                            console.error('Error fetching location:', err);
                            return res.status(500).json({ error: 'Failed to fetch location' });
                        }

                        if (!location) {
                            return res.json({ location: null, isSharing: false });
                        }

                        res.json({
                            location: {
                                lat: location.latitude,
                                lng: location.longitude,
                                accuracy: location.accuracy,
                                timestamp: location.timestamp
                            },
                            isSharing: true
                        });
                    }
                );
            }
        );
    } catch (error) {
        console.error('Error in get location:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Update location permission
app.post('/api/location-permission', (req, res) => {
    try {
        const { ownerPhone, viewerPhone, granted } = req.body;

        if (!ownerPhone || !viewerPhone) {
            return res.status(400).json({ error: 'Owner and viewer phone numbers are required' });
        }

        db.run(
            'INSERT OR REPLACE INTO location_permissions (owner_phone, viewer_phone, granted) VALUES (?, ?, ?)',
            [ownerPhone, viewerPhone, granted ? 1 : 0],
            function(err) {
                if (err) {
                    console.error('Error updating location permission:', err);
                    return res.status(500).json({ error: 'Failed to update permission' });
                }

                res.json({ 
                    success: true, 
                    message: `Location sharing ${granted ? 'enabled' : 'disabled'}` 
                });
            }
        );
    } catch (error) {
        console.error('Error in location permission:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Serve static files
app.use(express.static(path.join(__dirname)));

// WebSocket handling
io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // Handle user joining
    socket.on('user-joined', (phone) => {
        if (phone) {
            connectedUsers.set(phone, socket.id);
            userSockets.set(socket.id, phone);
            
            // Update user online status
            db.run('UPDATE users SET is_online = 1, last_seen = ? WHERE phone = ?', 
                [new Date().toISOString(), phone]);

            console.log(`User ${phone} joined with socket ${socket.id}`);
        }
    });

    // Handle location updates
    socket.on('location-update', (data) => {
        const { phone, location } = data;
        
        if (phone && location) {
            // Store location in database
            db.run(
                'INSERT INTO locations (phone, latitude, longitude, accuracy) VALUES (?, ?, ?, ?)',
                [phone, location.lat, location.lng, location.accuracy || null]
            );

            // Broadcast location to authorized viewers
            db.all(
                'SELECT viewer_phone FROM location_permissions WHERE owner_phone = ? AND granted = 1',
                [phone],
                (err, permissions) => {
                    if (!err && permissions) {
                        permissions.forEach(permission => {
                            const viewerSocketId = connectedUsers.get(permission.viewer_phone);
                            if (viewerSocketId) {
                                io.to(viewerSocketId).emit('location-update', {
                                    phone: phone,
                                    location: location
                                });
                            }
                        });
                    }
                }
            );

            console.log(`Location updated for ${phone}:`, location);
        }
    });

    // Handle location requests
    socket.on('get-location', (data) => {
        const { phone } = data;
        const viewerPhone = userSockets.get(socket.id);

        if (!viewerPhone) {
            socket.emit('location-error', { message: 'User not authenticated' });
            return;
        }

        // Check permissions and get location
        db.get(
            'SELECT * FROM location_permissions WHERE owner_phone = ? AND viewer_phone = ? AND granted = 1',
            [phone, viewerPhone],
            (err, permission) => {
                if (err || !permission) {
                    socket.emit('location-error', { message: 'Location sharing not permitted' });
                    return;
                }

                db.get(
                    'SELECT * FROM locations WHERE phone = ? ORDER BY timestamp DESC LIMIT 1',
                    [phone],
                    (err, location) => {
                        if (err || !location) {
                            socket.emit('location-error', { message: 'Location not available' });
                            return;
                        }

                        socket.emit('location-response', {
                            location: {
                                lat: location.latitude,
                                lng: location.longitude,
                                accuracy: location.accuracy,
                                timestamp: location.timestamp
                            }
                        });
                    }
                );
            }
        );
    });

    // Handle disconnection
    socket.on('disconnect', () => {
        const phone = userSockets.get(socket.id);
        if (phone) {
            connectedUsers.delete(phone);
            userSockets.delete(socket.id);
            
            // Update user offline status
            db.run('UPDATE users SET is_online = 0, last_seen = ? WHERE phone = ?', 
                [new Date().toISOString(), phone]);

            // Notify contacts that user went offline
            db.all(
                'SELECT user_phone FROM contacts WHERE contact_phone = ?',
                [phone],
                (err, contacts) => {
                    if (!err && contacts) {
                        contacts.forEach(contact => {
                            const contactSocketId = connectedUsers.get(contact.user_phone);
                            if (contactSocketId) {
                                io.to(contactSocketId).emit('user-offline', phone);
                            }
                        });
                    }
                }
            );

            console.log(`User ${phone} disconnected`);
        }
    });
});

// Utility functions
function validatePhoneNumber(phone) {
    const phoneRegex = /^\+?[\d\s\-\(\)]{10,15}$/;
    return phoneRegex.test(phone.replace(/\s/g, ''));
}

// Clean up expired OTPs
function cleanupExpiredOTPs() {
    db.run('DELETE FROM otp_sessions WHERE expires_at < ?', [new Date().toISOString()]);
}

// Start cleanup interval
setInterval(cleanupExpiredOTPs, 60000); // Every minute

// Start server
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`🚀 Location Tracker Server running on port ${PORT}`);
    console.log(`📍 WebSocket server ready`);
    console.log(`🌐 API endpoints available at http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('Shutting down server...');
    db.close((err) => {
        if (err) {
            console.error('Error closing database:', err);
        } else {
            console.log('Database connection closed');
        }
        process.exit(0);
    });
});

module.exports = { app, server, io };
