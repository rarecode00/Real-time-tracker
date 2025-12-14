console.log('Script loaded');

const socket = io();

const map = L.map('map');

if(navigator.geolocation){
    navigator.geolocation.watchPosition(position => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;

        console.log(`Latitude: ${lat}, Longitude: ${lon}`);        

        socket.emit('location-update', { latitude: lat, longitude: lon });
                
    }, error => {
        console.error('Error getting location: ', error);
    }, {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 5000
    });
}

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {    
    attribution: 'By Krishna Sharma'
}).addTo(map);

// Function to calculate a point 200m away from given coordinates
function getOffsetLocation(lat, lon, bearing = 45) {
    const R = 6378137; // Earth's radius in meters
    const distance = 200; // 200 meters
    
    const bearingRad = bearing * Math.PI / 180;
    const latRad = lat * Math.PI / 180;
    const lonRad = lon * Math.PI / 180;
    
    const newLatRad = Math.asin(
        Math.sin(latRad) * Math.cos(distance / R) +
        Math.cos(latRad) * Math.sin(distance / R) * Math.cos(bearingRad)
    );
    
    const newLonRad = lonRad + Math.atan2(
        Math.sin(bearingRad) * Math.sin(distance / R) * Math.cos(latRad),
        Math.cos(distance / R) - Math.sin(latRad) * Math.sin(newLatRad)
    );
    
    return {
        lat: newLatRad * 180 / Math.PI,
        lon: newLonRad * 180 / Math.PI
    };
}

function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6378137; // Earth's radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    
    return distance.toFixed(2); // Return distance in meters with 2 decimal places
}


let hasCentered = false;
const markers = {};
const offsetMarkers = {};
const routes = {};

socket.on('receive-location', (data) => {
    const { id, latitude, longitude } = data;
    const isMe = id === socket.id;

    if (markers[id]) {
        markers[id].setLatLng([latitude, longitude]);
    } else {       

        markers[id] = L.marker([latitude, longitude], 16)
            .addTo(map)            
    }

    // Calculate position 200m away (you can change bearing: 0=North, 90=East, 180=South, 270=West)
    const offset = getOffsetLocation(latitude, longitude, 45); // 45° = Northeast

    // Update or create offset marker (200m away)
    if (offsetMarkers[id]) {
        offsetMarkers[id].setLatLng([offset.lat, offset.lon]);
    } else {
        offsetMarkers[id] = L.marker([offset.lat, offset.lon], {
            icon: L.icon({
                iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
                shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
                iconSize: [25, 41],
                iconAnchor: [12, 41],
                popupAnchor: [1, -34],
                shadowSize: [41, 41]
            })
        })
        .bindPopup(`200m offset marker for ${isMe ? 'You' : 'Driver ' + id}`)
        .addTo(map);
    }

    // Calculate actual distance
    const distance = calculateDistance(latitude, longitude, offset.lat, offset.lon);

    // Create or update route line between markers
    if (routes[id]) {
        // Update existing route
        routes[id].polyline.setLatLngs([
            [latitude, longitude],
            [offset.lat, offset.lon]
        ]);
        routes[id].popup.setLatLng([
            (latitude + offset.lat) / 2,
            (longitude + offset.lon) / 2
        ]);
        routes[id].popup.setContent(`Distance: ${distance}m`);
    } else {
        // Create new route with polyline
        const polyline = L.polyline([
            [latitude, longitude],
            [offset.lat, offset.lon]
        ], {
            color: isMe ? '#3388ff' : '#ff6b6b',
            weight: 3,
            opacity: 0.7,
            dashArray: '10, 10' // Dashed line
        }).addTo(map);
        
        // Add distance label at midpoint
        const midLat = (latitude + offset.lat) / 2;
        const midLon = (longitude + offset.lon) / 2;
        
        const popup = L.popup({
            closeButton: false,
            autoClose: false,
            closeOnClick: false,
            className: 'distance-popup'
        })
        .setLatLng([midLat, midLon])
        .setContent(`Distance: ${distance}m`)
        .openOn(map);
        
        routes[id] = { polyline, popup };
    }

    // 👇 THIS is the key line
    const group = L.featureGroup(Object.values(markers));
    map.fitBounds(group.getBounds(), { padding: [50, 50] });
});

