// Main Application Logic
class LocationTrackerApp {
    constructor() {
        this.currentUser = null;
        this.socket = null;
        this.init();
    }

    init() {
        const savedUser = localStorage.getItem('currentUser');
        if (savedUser) {
            this.currentUser = JSON.parse(savedUser);
            this.showDashboard();
            this.initializeWebSocket();
            this.loadContacts();
        } else {
            this.showLogin();
        }
        if (window.mapManager) {
            window.mapManager.initMap();
        }
    }

    // Navigation
    showLogin() {
        this.hideAllSections();
        document.getElementById('loginSection').classList.add('active');
    }

    showDashboard() {
        this.hideAllSections();
        document.getElementById('dashboardSection').classList.add('active');
        document.getElementById('userPhone').textContent = this.currentUser.phone;
        this.updateLocationStatus();
    }

    hideAllSections() {
        const sections = document.querySelectorAll('.panel-section');
        sections.forEach(section => {
            section.classList.remove('active');
        });
    }

    // Auth
    login(phoneNumber) {
        this.currentUser = { phone: phoneNumber, isLocationSharing: false, contacts: [], location: null };
        localStorage.setItem('currentUser', JSON.stringify(this.currentUser));
        this.showDashboard();
        this.initializeWebSocket();
        this.requestLocationPermission();
    }

    logout() {
        if (this.socket) {
            this.socket.disconnect();
        }
        this.currentUser = null;
        localStorage.removeItem('currentUser');
        if (window.locationManager) {
            window.locationManager.stopTracking();
        }
        this.showLogin();
    }

    // WebSocket
    initializeWebSocket() {
        this.socket = io('http://localhost:3001');
        this.socket.on('connect', () => {
            this.socket.emit('user-joined', this.currentUser.phone);
        });
        this.socket.on('location-update', (data) => {
            if (window.mapManager) {
                window.mapManager.updateContactLocation(data);
            }
        });
        this.socket.on('user-offline', (phoneNumber) => {
            this.showNotification(`${phoneNumber} is offline`, 'warning');
            if (window.mapManager) {
                window.mapManager.removeContactMarker(phoneNumber);
            }
        });
    }

    // Contacts
    async loadContacts() {
        try {
            const response = await fetch(`/api/contacts/${this.currentUser.phone}`);
            this.currentUser.contacts = await response.json();
            this.updateContactsList();
        } catch (error) {
            console.error('Error loading contacts:', error);
            this.currentUser.contacts = [];
            this.updateContactsList();
        }
    }

    async addContact(phoneNumber) {
        if (!this.validatePhoneNumber(phoneNumber) || phoneNumber === this.currentUser.phone || this.currentUser.contacts.find(c => c.phone === phoneNumber)) {
            this.showNotification('Invalid or duplicate contact', 'error');
            return;
        }

        try {
            const response = await fetch('/api/contacts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userPhone: this.currentUser.phone, contactPhone: phoneNumber })
            });
            if (response.ok) {
                this.currentUser.contacts.push({ phone: phoneNumber, added: new Date().toISOString(), status: 'pending' });
                this.updateContactsList();
                this.showNotification('Contact added', 'success');
            } else {
                throw new Error('Failed to add contact');
            }
        } catch (error) {
            console.error('Error adding contact:', error);
        }
    }

    async removeContact(phoneNumber) {
        try {
            const response = await fetch(`/api/contacts/${this.currentUser.phone}/${phoneNumber}`, { method: 'DELETE' });
            if (response.ok) {
                this.currentUser.contacts = this.currentUser.contacts.filter(c => c.phone !== phoneNumber);
                this.updateContactsList();
                this.showNotification('Contact removed', 'success');
            } else {
                throw new Error('Failed to remove contact');
            }
        } catch (error) {
            console.error('Error removing contact:', error);
        }
    }

    updateContactsList() {
        const contactsList = document.getElementById('contactsList');
        contactsList.innerHTML = '';
        if (this.currentUser.contacts.length === 0) {
            contactsList.innerHTML = '<p class="no-contacts">No contacts yet.</p>';
            return;
        }
        this.currentUser.contacts.forEach(contact => {
            const item = document.createElement('div');
            item.className = 'contact-item';
            item.innerHTML = `
                <div class="contact-info" onclick="app.viewContactLocation('${contact.phone}')">
                    <div class="contact-phone">${contact.phone}</div>
                    <div class="contact-status">${contact.status === 'active' ? 'Online' : 'Offline'}</div>
                </div>
                <button onclick="app.removeContact('${contact.phone}')" class="btn-remove-contact">×</button>
            `;
            contactsList.appendChild(item);
        });
    }

    // Location
    async getAddressFromCoordinates(lat, lng) {
        try {
            const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
            const data = await response.json();
            if (data.address) {
                const { city, state, country } = data.address;
                return `${city || ''}, ${state || ''}, ${country || ''}`;
            }
        } catch (error) {
            console.error('Error fetching address:', error);
        }
        return 'Location not found';
    }

    async updateUserLocation() {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(async (position) => {
                const { latitude, longitude } = position.coords;
                this.currentUser.location = { lat: latitude, lng: longitude };
                if (window.mapManager) {
                    window.mapManager.updateUserLocation(this.currentUser.location);
                }
                const address = await this.getAddressFromCoordinates(latitude, longitude);
                const locationElement = document.getElementById('userLocation');
                if (locationElement) {
                    locationElement.textContent = address;
                }
            }, (error) => {
                console.error('Error getting location', error);
                this.showNotification('Could not get your location.', 'error');
            });
        }
    }

    updateLocationStatus() {
        const sharingToggle = document.getElementById('sharingEnabled');
        sharingToggle.checked = this.currentUser.isLocationSharing;
    }
    
    requestLocationPermission() {
        if (navigator.geolocation) {
            this.updateUserLocation();
        } else {
            this.showNotification('Geolocation is not supported by your browser.', 'error');
        }
    }

    toggleSharing(isEnabled) {
        this.currentUser.isLocationSharing = isEnabled;
        localStorage.setItem('currentUser', JSON.stringify(this.currentUser));
        this.showNotification(`Location sharing ${isEnabled ? 'enabled' : 'disabled'}`, 'success');
        // Here you would typically start/stop broadcasting location to the server
    }

    viewContactLocation(phoneNumber) {
        this.loadContactLocation(phoneNumber);
    }

    async loadContactLocation(phoneNumber) {
        try {
            const response = await fetch(`/api/location/${phoneNumber}?viewer=${this.currentUser.phone}`);
            const data = await response.json();
            if (data.location && data.isSharing) {
                if (window.mapManager) {
                    window.mapManager.showContactLocation(phoneNumber, data);
                }
            } else {
                this.showNotification('Location not available', 'warning');
            }
        } catch (error) {
            console.error('Error loading location:', error);
        }
    }

    // Utils
    validatePhoneNumber(phone) {
        return /^\+?[\d\s\-\(\)]{10,15}$/.test(phone.replace(/\s/g, ''));
    }

    showNotification(message, type = 'success') {
        const notification = document.getElementById('notification');
        notification.textContent = message;
        notification.className = `notification ${type}`;
        setTimeout(() => notification.classList.add('hidden'), 3000);
    }
    
    formatPhoneNumber(phone) {
        const cleaned = phone.replace(/\D/g, '');
        if (cleaned.length === 10) return `+1${cleaned}`;
        if (cleaned.length === 11 && cleaned.startsWith('1')) return `+${cleaned}`;
        if (!phone.startsWith('+')) return `+${cleaned}`;
        return phone;
    }
}

const app = new LocationTrackerApp();

// Globals for onclick handlers
function sendOTP() {
    const phoneInput = document.getElementById('phoneNumber');
    const phone = app.formatPhoneNumber(phoneInput.value.trim());
    if (app.validatePhoneNumber(phone)) {
        // In a real app, you would send an OTP here
        app.login(phone); // Simplified login for demo
        document.getElementById('phoneInputForm').classList.add('hidden');
        document.getElementById('otpForm').classList.remove('hidden');
    } else {
        app.showNotification('Invalid phone number', 'error');
    }
}

function verifyOTP() {
    // In a real app, you would verify the OTP
    app.showNotification('Login successful!', 'success');
}

function resendOTP() {
    app.showNotification('OTP resent!', 'success');
}

function logout() {
    if (confirm('Are you sure you want to logout?')) {
        app.logout();
    }
}

function requestLocationPermission() {
    if (window.locationManager) {
        window.locationManager.requestPermission();
    }
}

function toggleSharing() {
    if (window.locationManager) {
        const isEnabled = document.getElementById('sharingEnabled').checked;
        window.locationManager.toggleSharing(isEnabled);
    }
}

function addContact() {
    const phoneInput = document.getElementById('newContactPhone');
    const phoneNumber = app.formatPhoneNumber(phoneInput.value.trim());
    if (phoneNumber) {
        app.addContact(phoneNumber);
        phoneInput.value = '';
    }
}