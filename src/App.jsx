import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AppShell from './components/AppShell.jsx';
import Monitors from './components/Monitors.jsx';
import Home from './pages/Home.jsx';
import LiveMap from './pages/LiveMap.jsx';
import BusRoutes from './pages/BusRoutes.jsx';
import BusTracking from './pages/BusTracking.jsx';
import Geofence from './pages/Geofence.jsx';
import Events from './pages/Events.jsx';
import Occupancy from './pages/Occupancy.jsx';
import Alternatives from './pages/Alternatives.jsx';
import Announcements from './pages/Announcements.jsx';
import Profile from './pages/Profile.jsx';
import Favourites from './pages/Favourites.jsx';
import Reminders from './pages/Reminders.jsx';
import Feedback from './pages/Feedback.jsx';
import Settings from './pages/Settings.jsx';
import OfflineInfo from './pages/OfflineInfo.jsx';

export default function App() {
  return (
    <>
      <Monitors />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/map" element={<LiveMap />} />
          <Route path="/routes" element={<BusRoutes />} />
          <Route path="/bus/:busNo" element={<BusTracking />} />
          <Route path="/geofence" element={<Geofence />} />
          <Route path="/events" element={<Events />} />
          <Route path="/occupancy" element={<Occupancy />} />
          <Route path="/alternatives" element={<Alternatives />} />
          <Route path="/announcements" element={<Announcements />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/favourites" element={<Favourites />} />
          <Route path="/reminders" element={<Reminders />} />
          <Route path="/feedback" element={<Feedback />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/offline" element={<OfflineInfo />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </>
  );
}
