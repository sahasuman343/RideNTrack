# Fair meeting point

Riders on one trip often start from different parts of a city. On a planned
trip, the **Meeting point** card lets each rider tap **I start from here**,
and the captain gets a meetup spot that is fair to everyone.

- **The fair spot** (`shared/meetingPoint.ts`) is the centre of the smallest
  circle around everyone's start. That keeps the longest ride to the meetup
  as short as possible, so nobody rides an hour while others ride ten
  minutes. If the trip has a destination, the spot slides towards it as long
  as nobody's ride grows more than 15% (or 1 km). That way the group meets
  on the way out.
- **Real places**: the captain sees up to three fuel stops near the fair spot
  (Mapbox Search Box, `gas_station`), each with **Meet here**, or can pin the
  exact spot.
- **Setting it** (`set_trip_meeting_point`) adds or moves the trip's one
  `meetup` stop, right after the start, and posts an announcement so riders
  hear about it. Auto check-in at the meetup works as before. It can only
  change before the ride starts.

## Privacy

Start points are often homes, so:

- they live in `ride_start_points` with row security and no policies, and
  are read and written only through `get_ride_start_points` and
  `set_my_start_point`;
- only riders on that trip can see them, and other riders' starts come back
  rounded to 2 decimal places (about 1 km);
- they are deleted when the ride ends, when a rider leaves the trip, or when
  the rider taps **Remove**.

Migration: `076_fair_meeting_point.sql`.
