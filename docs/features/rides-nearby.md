# Rides nearby

The Join screen has a **Rides near you** card. A tap asks for location
(only then) and lists upcoming public rides whose start, or meetup stop, is
within 150 km, nearest first.

- `get_rides_nearby(lat, lng, radius_km, limit)` returns only rides that are
  `public`, `planned`, not Ride now rides, and dated today or later (or not
  dated). The rider's location is used for the query and never stored.
- Each row shows distance (and whether it's to the meetup), the day, the
  riders so far against capacity, the club or captain, and whether it's paid.
- **Join** calls `join_public_ride(ride_id)`: no code is needed for a public
  ride. It respects capacity and refuses private or invite-only rides,
  rides that have started, and paid rides. Paid rides show **Register** and
  open the trip page instead.

Captains make a ride appear here by setting its access mode to **Public
Community** on the trip page.

Migration: `077_rides_nearby.sql`.
