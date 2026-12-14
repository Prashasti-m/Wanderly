# Wanderly

## Personalized itinerary generation

Copy `backend/.env.example` to `backend/.env` and set `GEMINI_API_KEY` there. The key is only read by the Express backend. The default `GEMINI_MODEL` is `gemini-3.5-flash-lite`; it can be changed to another model available to your Google AI Studio project.

Itinerary generation researches named attractions and food venues from OpenStreetMap before calling Gemini. The model can select only those supplied places; the backend validates its JSON, dates, budgets, and place IDs before saving. Road times use the configured OSRM service when available, with a geographic estimate as a fallback. Estimates are not live prices.

The default public OpenStreetMap and OSRM endpoints are intended for light development traffic. Configure compatible services through the `OSM_*` and `OSRM_BASE_URL` backend variables for deployment. Keep a descriptive `OSM_USER_AGENT`, cache results, and follow the providers’ current usage policies.

With `OSM_OVERPASS_URL=auto`, place queries use the continent-specific DRESel endpoint selected from destination coordinates, then fall back to the global Private.Coffee instance. Requests are serialized within each backend process to respect shared-service limits. Review the [OpenStreetMap Overpass instance list](https://wiki.openstreetmap.org/wiki/OSM_Server_Side_Script#Public_Overpass_API_instances) and configure a suitable hosted or self-hosted service for production traffic. The public Nominatim service is limited to one request per second across the application and requires an identifying user agent; see its [usage policy](https://operations.osmfoundation.org/policies/nominatim/).
