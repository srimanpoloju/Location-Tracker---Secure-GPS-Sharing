// Map Management System using Leaflet
class MapManager {
    constructor() {
        this.map = null;
        this.userMarker = null;
        this.contactMarkers = new Map();
    }

    initMap() {
        if (this.map) return;

        try {
            this.map = L.map('map', { zoomControl: false }).setView([37.7749, -122.4194], 13);
            L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
                subdomains: 'abcd',
                maxZoom: 19
            }).addTo(this.map);
        } catch (error) {
            console.error('Error initializing map:', error);
        }
    }

    updateUserLocation(location) {
        if (!this.map) return;
        const latlng = [location.lat, location.lng];
        if (this.userMarker) {
            this.userMarker.setLatLng(latlng);
        } else {
            this.userMarker = L.marker(latlng, { icon: this.createUserIcon() }).addTo(this.map);
        }
        this.map.setView(latlng, 15);
    }

    showContactLocation(phoneNumber, locationData) {
        if (!this.map) return;
        const latlng = [locationData.location.lat, locationData.location.lng];
        let marker = this.contactMarkers.get(phoneNumber);

        if (marker) {
            marker.setLatLng(latlng);
        } else {
            marker = L.marker(latlng, { icon: this.createContactIcon() }).addTo(this.map);
            this.contactMarkers.set(phoneNumber, marker);
        }
        marker.bindPopup(`<b>${phoneNumber}</b><br>Last seen: ${new Date(locationData.location.timestamp).toLocaleTimeString()}`).openPopup();
        this.map.setView(latlng, 15);
    }
    
    updateContactLocation(data) {
        this.showContactLocation(data.phone, data);
    }

    removeContactMarker(phoneNumber) {
        const marker = this.contactMarkers.get(phoneNumber);
        if (marker) {
            this.map.removeLayer(marker);
            this.contactMarkers.delete(phoneNumber);
        }
    }

    createUserIcon() {
        return L.divIcon({
            className: 'user-location-marker',
            html: '<div class="user-marker-dot"></div><div class="user-marker-pulse"></div>',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
        });
    }

    createContactIcon() {
        return L.divIcon({
            className: 'contact-location-marker',
            html: '<div class="contact-marker-dot"></div>',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
        });
    }
}

const mapManager = new MapManager();
window.mapManager = mapManager;
document.addEventListener('DOMContentLoaded', () => {
    mapManager.initMap();
});