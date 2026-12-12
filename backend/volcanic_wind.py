"""Cached atmospheric wind profile for a selected volcano using Open-Meteo."""

from __future__ import annotations

import hashlib
import math
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

import httpx

from magma_service import get_transport
from magma_transport import MagmaUnavailable


BASE_URL = "https://api.open-meteo.com/v1/forecast"
HISTORICAL_BASE_URL = "https://historical-forecast-api.open-meteo.com/v1/forecast"
HOURLY = (
    "wind_speed_10m,wind_direction_10m,"
    "wind_speed_850hPa,wind_direction_850hPa,"
    "wind_speed_700hPa,wind_direction_700hPa"
)


def _direction(degrees: float) -> str:
    return ("Utara", "Timur Laut", "Timur", "Tenggara", "Selatan",
            "Barat Daya", "Barat", "Barat Laut")[int((degrees + 22.5) // 45) % 8]


async def get_volcanic_wind(lat: float, lng: float) -> dict:
    if not (math.isfinite(lat) and math.isfinite(lng)) or not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise ValueError("Koordinat tidak valid")
    transport = get_transport()
    lat_q, lng_q = round(lat, 3), round(lng, 3)
    cache_key = "open-meteo-wind:" + hashlib.sha256(f"{lat_q}:{lng_q}".encode()).hexdigest()
    cached = transport.state.get_cache(cache_key)
    if cached and not cached.stale:
        data, fetched_at, stale = cached.data, cached.fetched_at, False
    else:
        try:
            params = {"latitude": lat_q, "longitude": lng_q, "hourly": HOURLY,
                      "forecast_days": "1", "timezone": "UTC", "wind_speed_unit": "kmh"}
            async with httpx.AsyncClient(timeout=15, follow_redirects=False) as client:
                response = await client.get(BASE_URL, params=params)
            response.raise_for_status()
            payload = response.json()
            hourly = payload.get("hourly") if isinstance(payload, dict) else None
            times = hourly.get("time") if isinstance(hourly, dict) else None
            if not isinstance(times, list) or not times:
                raise ValueError("Wind forecast unavailable")
            rows = []
            variables = (
                ("wind_speed_10m", "wind_direction_10m", 10),
                ("wind_speed_850hPa", "wind_direction_850hPa", 1500),
                ("wind_speed_700hPa", "wind_direction_700hPa", 3000),
            )
            for index, time_value in enumerate(times[:24]):
                levels = []
                for speed_key, direction_key, altitude in variables:
                    speeds, directions = hourly.get(speed_key), hourly.get(direction_key)
                    speed = speeds[index] if isinstance(speeds, list) and index < len(speeds) else None
                    direction = directions[index] if isinstance(directions, list) and index < len(directions) else None
                    if isinstance(speed, (int, float)) and isinstance(direction, (int, float)):
                        levels.append({"altitude_m": altitude, "speed_kmh": speed,
                                       "direction_deg": direction, "direction": _direction(direction)})
                rows.append({"time": time_value, "levels": levels})
            if not any(row["levels"] for row in rows):
                raise ValueError("Wind forecast has no supported levels")
            data = {"latitude": payload.get("latitude"), "longitude": payload.get("longitude"),
                    "elevation_m": payload.get("elevation"), "timezone": payload.get("timezone"),
                    "hourly": rows, "model": "Open-Meteo Best Match"}
            transport.state.save_cache(cache_key, data, 900, 3600)
            saved = transport.state.get_cache(cache_key)
            fetched_at, stale = saved.fetched_at, False
        except (httpx.HTTPError, ValueError, RuntimeError, TypeError):
            cached = transport.state.get_cache(cache_key)
            if not cached:
                raise MagmaUnavailable("Data angin belum tersedia") from None
            data, fetched_at, stale = cached.data, cached.fetched_at, True
    return {"source": "Open-Meteo", "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
            "stale": stale, "disclaimer": "Prakiraan angin atmosfer, bukan model dispersi atau peringatan abu vulkanik.",
            "data": data}


def _wind_vector(speed_kmh: float, direction_from_deg: float) -> tuple[float, float]:
    speed_ms = speed_kmh / 3.6
    direction = math.radians(direction_from_deg)
    # Meteorological direction points to where the wind comes from.
    return -speed_ms * math.sin(direction), -speed_ms * math.cos(direction)


def _interpolate_event_wind(hourly: dict, target_time: datetime,
                            level_specs: tuple[tuple[int, int], ...] = ((600, 4200), (500, 5600))) -> list[dict]:
    times = hourly.get("time")
    if not isinstance(times, list):
        return []
    parsed = []
    for i, value in enumerate(times):
        try:
            parsed.append((datetime.fromisoformat(value).replace(tzinfo=timezone.utc), i))
        except (TypeError, ValueError):
            continue
    before = [item for item in parsed if item[0] <= target_time]
    after = [item for item in parsed if item[0] >= target_time]
    if not before or not after:
        return []
    left_time, left = before[-1]
    right_time, right = after[0]
    fraction = 0.0 if left == right else (target_time - left_time).total_seconds() / (right_time - left_time).total_seconds()
    output = []
    for level, approximate_altitude in level_specs:
        speed_values = hourly.get(f"wind_speed_{level}hPa")
        direction_values = hourly.get(f"wind_direction_{level}hPa")
        height_values = hourly.get(f"geopotential_height_{level}hPa")
        if not all(isinstance(items, list) and len(items) > max(left, right)
                   for items in (speed_values, direction_values, height_values)):
            continue
        values = (speed_values[left], direction_values[left], height_values[left],
                  speed_values[right], direction_values[right], height_values[right])
        if not all(isinstance(value, (int, float)) and math.isfinite(value) for value in values):
            continue
        u0, v0 = _wind_vector(speed_values[left], direction_values[left])
        u1, v1 = _wind_vector(speed_values[right], direction_values[right])
        u = u0 + (u1 - u0) * fraction
        v = v0 + (v1 - v0) * fraction
        speed_ms = math.hypot(u, v)
        direction_from = (math.degrees(math.atan2(-u, -v)) + 360) % 360
        height = height_values[left] + (height_values[right] - height_values[left]) * fraction
        output.append({
            "pressure_hpa": level,
            "approximate_altitude_m_asl": approximate_altitude,
            "geopotential_height_m_asl": round(height, 1),
            "wind_speed_ms": round(speed_ms, 2),
            "wind_speed_kmh": round(speed_ms * 3.6, 2),
            "wind_direction_from_deg": round(direction_from, 1),
            "u_east_ms": round(u, 3),
            "v_north_ms": round(v, 3),
            "interpolated_at_utc": target_time.isoformat(),
            "interpolation": "linear in eastward/northward wind components between bracketing hourly records",
        })
    return output


def _interpolate_wind_at_height(levels: list[dict], target_height_m: float) -> dict | None:
    ordered = sorted(levels, key=lambda item: item["geopotential_height_m_asl"])
    for lower, upper in zip(ordered, ordered[1:]):
        z0, z1 = lower["geopotential_height_m_asl"], upper["geopotential_height_m_asl"]
        if z0 <= target_height_m <= z1:
            fraction = (target_height_m - z0) / (z1 - z0)
            u = lower["u_east_ms"] + (upper["u_east_ms"] - lower["u_east_ms"]) * fraction
            v = lower["v_north_ms"] + (upper["v_north_ms"] - lower["v_north_ms"]) * fraction
            speed_ms = math.hypot(u, v)
            direction_from = (math.degrees(math.atan2(-u, -v)) + 360) % 360
            return {
                "altitude_m_asl": target_height_m,
                "bracketing_pressure_levels_hpa": [lower["pressure_hpa"], upper["pressure_hpa"]],
                "interpolation_fraction_from_lower": round(fraction, 4),
                "wind_speed_ms": round(speed_ms, 2),
                "wind_speed_kmh": round(speed_ms * 3.6, 2),
                "wind_direction_from_deg": round(direction_from, 1),
                "wind_direction_toward_deg": round((direction_from + 180) % 360, 1),
                "u_east_ms": round(u, 3),
                "v_north_ms": round(v, 3),
                "interpolation": "linear in eastward/northward wind components between geopotential heights",
            }
    return None


async def get_semeru_historical_wind() -> dict:
    """Fetch archived pressure-level winds at the user-specified Semeru event time."""
    lat, lng = -8.108, 112.92
    event_time = datetime(2026, 7, 14, 13, 15, tzinfo=timezone.utc)  # 20:15 WIB
    cache_key = "open-meteo-historical-semeru-20260714-2015-v1"
    state = get_transport().state
    cached = state.get_cache(cache_key)
    if cached and not cached.stale:
        data, fetched_at, stale = cached.data, cached.fetched_at, False
    else:
        try:
            params = {
                "latitude": lat,
                "longitude": lng,
                "start_date": "2026-07-14",
                "end_date": "2026-07-14",
                "hourly": ",".join(
                    f"{variable}_{level}hPa"
                    for level in (600, 500)
                    for variable in ("wind_speed", "wind_direction", "geopotential_height")
                ),
                "timezone": "UTC",
                "wind_speed_unit": "kmh",
            }
            async with httpx.AsyncClient(timeout=20, follow_redirects=False) as client:
                response = await client.get(HISTORICAL_BASE_URL, params=params)
            if response.url.host != "historical-forecast-api.open-meteo.com":
                raise ValueError("Open-Meteo redirected outside its documented host")
            response.raise_for_status()
            payload = response.json()
            hourly = payload.get("hourly") if isinstance(payload, dict) else None
            times = hourly.get("time") if isinstance(hourly, dict) else None
            if not isinstance(times, list) or not times:
                raise ValueError("Historical wind data unavailable")
            event_profile = _interpolate_event_wind(hourly, event_time)
            if not event_profile:
                raise ValueError("Historical event-time wind profile is incomplete")
            data = {
                "event_time_utc": event_time.isoformat(),
                "event_time_wib": "2026-07-14 20:15 WIB",
                "event_verification": "Verified against MAGMA VEN at 2026-07-14 20:15 WIB.",
                "latitude": payload.get("latitude"),
                "longitude": payload.get("longitude"),
                "grid_elevation_m": payload.get("elevation"),
                "timezone": payload.get("timezone"),
                "model_selection": "Open-Meteo Best Match API default; response source model is not pinned.",
                "hourly_units": payload.get("hourly_units"),
                "event_profile": event_profile,
                "plume_top_observation": {
                    "above_summit_m": 1000,
                    "above_sea_level_m": 4676,
                    "source": "MAGMA VEN visual report; Semeru summit elevation 3676 m from Volcano List.",
                    "observed_direction": "timur laut dan timur (VEN); VONA terdekat sebelumnya 19:48 WIB melaporkan timur dengan tinggi 900 m di atas puncak. VONA 04:19 WIB esok hari tidak diasosiasikan otomatis.",
                },
                "wind_at_observed_plume_top": _interpolate_wind_at_height(event_profile, 4676),
                "hourly": hourly,
                "wind_component_convention": "u positive east, v positive north; meteorological direction is converted from direction-from to direction-to.",
            }
            state.save_cache(cache_key, data, 86400, 604800)
            saved = state.get_cache(cache_key)
            fetched_at, stale = saved.fetched_at, False
        except (httpx.HTTPError, ValueError, RuntimeError, TypeError, OverflowError):
            cached = state.get_cache(cache_key)
            if not cached:
                raise MagmaUnavailable("Historical Open-Meteo wind profile is currently unavailable") from None
            data, fetched_at, stale = cached.data, cached.fetched_at, True
    if not data.get("wind_at_observed_plume_top"):
        hourly = data.get("hourly")
        event_profile = _interpolate_event_wind(hourly, event_time) if isinstance(hourly, dict) else []
        if event_profile:
            data = {
                **data,
                "event_verification": "Verified against MAGMA VEN at 2026-07-14 20:15 WIB.",
                "plume_top_observation": {
                    "above_summit_m": 1000,
                    "above_sea_level_m": 4676,
                    "source": "MAGMA VEN visual report; Semeru summit elevation 3676 m from Volcano List.",
                    "observed_direction": "timur laut dan timur (VEN); VONA terdekat sebelumnya 19:48 WIB melaporkan timur dengan tinggi 900 m di atas puncak. VONA 04:19 WIB esok hari tidak diasosiasikan otomatis.",
                },
                "event_profile": event_profile,
                "wind_at_observed_plume_top": _interpolate_wind_at_height(event_profile, 4676),
            }
    return {
        "source": "Open-Meteo Historical Forecast API",
        "fetched_at": datetime.fromtimestamp(fetched_at, timezone.utc).isoformat(),
        "stale": stale,
        "disclaimer": "Angin historis atmosfer pada grid model, bukan hasil lintasan atau konsentrasi abu. Event diverifikasi di MAGMA VEN.",
        "data": data,
    }


PRESSURE_LEVELS = ((850, 1500), (700, 3000), (600, 4200), (500, 5600),
                   (400, 7200), (300, 9200), (250, 10400), (200, 11800))


async def _historical_hourly_at(lat: float, lng: float, event_time: datetime) -> tuple[dict, bool, str, float]:
    """Fetch one cached model grid at the current trajectory position."""
    state = get_transport().state
    start_date = event_time.date().isoformat()
    end_date = (event_time + timedelta(days=1)).date().isoformat()
    recent = event_time >= datetime.now(timezone.utc) - timedelta(days=4)
    api_url = BASE_URL if recent else HISTORICAL_BASE_URL
    api_source = "Open-Meteo Forecast API" if recent else "Open-Meteo Historical Forecast API"
    lat_q, lng_q = round(lat, 3), round(lng, 3)
    key = "open-meteo-event-grid-v1:" + hashlib.sha256(
        f"{lat_q}:{lng_q}:{start_date}:{end_date}:{api_source}".encode()).hexdigest()
    cached = state.get_cache(key)
    if cached and not cached.stale:
        return cached.data, False, api_source, cached.fetched_at
    try:
        params = {
            "latitude": lat_q, "longitude": lng_q,
            "hourly": ",".join(f"{variable}_{level}hPa"
                               for level, _ in PRESSURE_LEVELS
                               for variable in ("wind_speed", "wind_direction", "geopotential_height")),
            "timezone": "UTC", "wind_speed_unit": "kmh",
        }
        if recent:
            params.update({"past_days": "5", "forecast_days": "2"})
        else:
            params.update({"start_date": start_date, "end_date": end_date})
        async with httpx.AsyncClient(timeout=20, follow_redirects=False) as client:
            response = await client.get(api_url, params=params)
        if response.url.host != urlparse(api_url).hostname:
            raise ValueError("Unexpected weather host")
        response.raise_for_status()
        payload = response.json()
        hourly = payload.get("hourly") if isinstance(payload, dict) else None
        if not isinstance(hourly, dict) or not isinstance(hourly.get("time"), list):
            raise ValueError("Historical wind grid has no hourly data")
        state.save_cache(key, hourly, 86400, 604800)
        saved = state.get_cache(key)
        return hourly, False, api_source, saved.fetched_at
    except (httpx.HTTPError, ValueError, RuntimeError, TypeError):
        if cached:
            return cached.data, True, api_source, cached.fetched_at
        raise MagmaUnavailable("Historical wind grid is unavailable") from None


async def get_eruption_trajectory(lat: float, lng: float, elevation_m: float,
                                  plume_height_m: float, event_time: datetime) -> dict:
    """Four-hour model-wind advection of a parcel at the reported plume top."""
    if (not all(math.isfinite(value) for value in (lat, lng, elevation_m, plume_height_m))
            or not (-90 <= lat <= 90 and -180 <= lng <= 180)
            or not (0 <= elevation_m <= 9000 and 0 < plume_height_m <= 20000)
            or event_time.tzinfo is None or event_time > datetime.now(timezone.utc)):
        raise ValueError("Invalid eruption parameters")
    event_time = event_time.astimezone(timezone.utc)
    altitude = elevation_m + plume_height_m
    positions = [[lng, lat]]
    samples = [{"time_utc": event_time.isoformat(), "latitude": lat, "longitude": lng}]
    current_time = event_time
    stale = False
    sources = set()
    fetched_times = []
    for _ in range(4):
        hourly, grid_stale, source, grid_fetched_at = await _historical_hourly_at(lat, lng, current_time)
        sources.add(source)
        fetched_times.append(grid_fetched_at)
        levels = _interpolate_event_wind(hourly, current_time, PRESSURE_LEVELS)
        wind = _interpolate_wind_at_height(levels, altitude)
        if wind is None:
            raise MagmaUnavailable("Pressure-level wind does not bracket the observed plume altitude")
        if grid_stale:
            stale = True
        # One-hour explicit Euler advection. Re-sample the model at each new position.
        lat += wind["v_north_ms"] * 3600 / 111320
        lng += wind["u_east_ms"] * 3600 / (111320 * max(0.05, math.cos(math.radians(lat))))
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            raise MagmaUnavailable("Trajectory left valid coordinates")
        current_time += timedelta(hours=1)
        positions.append([round(lng, 6), round(lat, 6)])
        samples.append({"time_utc": current_time.isoformat(), "latitude": round(lat, 6),
                        "longitude": round(lng, 6), "wind": wind})
    return {
        "source": " / ".join(sorted(sources)),
        "fetched_at": datetime.fromtimestamp(min(fetched_times), timezone.utc).isoformat(),
        "computed_at": datetime.now(timezone.utc).isoformat(), "stale": stale,
        "event_time_utc": event_time.isoformat(),
        "altitude_m_asl": altitude,
        "disclaimer": "Estimasi adveksi parcel pada satu ketinggian selama 4 jam; bukan deposisi, konsentrasi, area terdampak, atau peringatan resmi. Tidak memodelkan perubahan ketinggian abu maupun turbulensi.",
        "method": "Hourly Euler advection; wind vectors interpolated in time and geopotential height, resampled at each position; Open-Meteo Best Match model.",
        "trajectory": {"type": "Feature", "properties": {"source": "Open-Meteo", "event_time_utc": event_time.isoformat()},
                       "geometry": {"type": "LineString", "coordinates": positions}},
        "samples": samples,
    }
