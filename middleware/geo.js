// Haversine formula — distance between two lat/lng points in meters
const getDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Middleware: only allows request if user is within office radius
const requireOfficeLocation = (req, res, next) => {
  const { latitude, longitude } = req.body;

  if (latitude == null || longitude == null)
    return res.status(400).json({
      success: false,
      message: 'Location coordinates are required. Please enable location access.',
    });

  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);

  if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180)
    return res.status(400).json({ success: false, message: 'Invalid coordinates' });

  const officeLat = parseFloat(process.env.OFFICE_LATITUDE);
  const officeLng = parseFloat(process.env.OFFICE_LONGITUDE);
  const radius = parseFloat(process.env.OFFICE_RADIUS_METERS) || 100;

  const distance = Math.round(getDistance(officeLat, officeLng, lat, lng));

  if (distance > radius)
    return res.status(403).json({
      success: false,
      message: `You must be within ${radius}m of the office. Your distance: ${distance}m.`,
      data: { distance, requiredRadius: radius },
    });

  req.geo = { latitude: lat, longitude: lng, distance };
  next();
};

module.exports = { requireOfficeLocation };
