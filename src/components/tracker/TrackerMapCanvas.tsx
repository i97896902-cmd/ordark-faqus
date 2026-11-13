import React, { useEffect, useRef } from 'react';
import {
  Map,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useMapsLibrary,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Bike, MapPin, Store } from 'lucide-react';
import { Order } from '../../types';
import { LatLngPoint, useLiveTrackerController } from './useLiveTrackerController';

interface RouteAndCameraControllerProps {
  storeLatLng: LatLngPoint;
  courierLatLng: LatLngPoint;
  customerLatLng: LatLngPoint;
  autoFollow: boolean;
  fitBoundsTrigger: number;
}

const RouteAndCameraController: React.FC<RouteAndCameraControllerProps> = ({
  storeLatLng,
  courierLatLng,
  customerLatLng,
  autoFollow,
  fitBoundsTrigger,
}) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');
  const completedPolylineRef = useRef<{
    setPath: (path: LatLngPoint[]) => void;
    setMap: (m: unknown) => void;
  } | null>(null);
  const remainingPolylineRef = useRef<{
    setPath: (path: LatLngPoint[]) => void;
    setMap: (m: unknown) => void;
  } | null>(null);

  useEffect(() => {
    if (!map || !mapsLib?.Polyline) return;

    if (!completedPolylineRef.current) {
      completedPolylineRef.current = new mapsLib.Polyline({
        strokeColor: '#10b981',
        strokeOpacity: 0.9,
        strokeWeight: 5,
        geodesic: true,
        map,
      });
    }

    if (!remainingPolylineRef.current) {
      remainingPolylineRef.current = new mapsLib.Polyline({
        strokeColor: '#f59e0b',
        strokeOpacity: 0.95,
        strokeWeight: 4,
        geodesic: true,
        map,
      });
    }

    completedPolylineRef.current?.setPath([storeLatLng, courierLatLng]);
    remainingPolylineRef.current?.setPath([courierLatLng, customerLatLng]);
  }, [map, mapsLib, storeLatLng, courierLatLng, customerLatLng]);

  useEffect(() => {
    return () => {
      if (completedPolylineRef.current) {
        completedPolylineRef.current.setMap(null);
        completedPolylineRef.current = null;
      }
      if (remainingPolylineRef.current) {
        remainingPolylineRef.current.setMap(null);
        remainingPolylineRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!map || !autoFollow) return;
    map.panTo(courierLatLng);
  }, [map, courierLatLng.lat, courierLatLng.lng, autoFollow]);

  useEffect(() => {
    if (!map || fitBoundsTrigger === 0 || !coreLib?.LatLngBounds) return;
    const bounds = new coreLib.LatLngBounds();
    bounds.extend(storeLatLng);
    bounds.extend(courierLatLng);
    bounds.extend(customerLatLng);
    map.fitBounds(bounds, 55);
  }, [map, coreLib, fitBoundsTrigger, storeLatLng, courierLatLng, customerLatLng]);

  return null;
};

interface TrackerMapCanvasProps {
  order: Order;
  ctrl: ReturnType<typeof useLiveTrackerController>;
}

export const TrackerMapCanvas: React.FC<TrackerMapCanvasProps> = ({ order, ctrl }) => {
  const [courierMarkerRef, courierMarker] = useAdvancedMarkerRef();

  return (
    <div className="relative w-full h-72 sm:h-88 overflow-hidden">
      <Map
        defaultCenter={ctrl.activeCoordinates}
        defaultZoom={15}
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        gestureHandling="greedy"
        disableDefaultUI={false}
        style={{ width: '100%', height: '100%' }}
      >
        <RouteAndCameraController
          storeLatLng={ctrl.storeLatLng}
          courierLatLng={ctrl.activeCoordinates}
          customerLatLng={ctrl.customerLatLng}
          autoFollow={ctrl.autoFollow}
          fitBoundsTrigger={ctrl.fitBoundsTrigger}
        />

        <AdvancedMarker
          position={ctrl.storeLatLng}
          title={`المتجر: ${order.storeName}`}
          onClick={() => ctrl.setSelectedInfoMarker('store')}
        >
          <div className="flex flex-col items-center cursor-pointer">
            <div className="px-2 py-0.5 rounded-md bg-brand-deep/95 border border-brand text-[13px] font-bold text-paper mb-1 whitespace-nowrap">
              المتجر ({order.storeName})
            </div>
            <div className="w-8 h-8 rounded-full bg-brand border-2 border-white text-white flex items-center justify-center">
              <Store className="w-4 h-4" />
            </div>
          </div>
        </AdvancedMarker>

        <AdvancedMarker
          position={ctrl.customerLatLng}
          title="موقع تسليم الطلب (العميل)"
          onClick={() => ctrl.setSelectedInfoMarker('customer')}
        >
          <div className="flex flex-col items-center cursor-pointer">
            <div className="px-2 py-0.5 rounded-md bg-blue-950/95 border border-blue-400 text-[13px] font-bold text-blue-200 mb-1 whitespace-nowrap">
              موقع التسليم ({order.customerName})
            </div>
            <div className="w-8 h-8 rounded-full bg-blue-600 border-2 border-white text-white flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
        </AdvancedMarker>

        <AdvancedMarker
          ref={courierMarkerRef}
          position={ctrl.activeCoordinates}
          title={`الكابتن: ${ctrl.courier.name}`}
          onClick={() => ctrl.setSelectedInfoMarker('courier')}
          zIndex={30}
        >
          <div className="flex flex-col items-center cursor-pointer">
            <div className="px-2.5 py-0.5 rounded-md bg-ink border border-sand text-[13px] font-bold text-warning mb-1 whitespace-nowrap flex items-center gap-1">
              <span>🛵 {ctrl.courier.name}</span>
              <span className="text-[13px] text-paper font-mono">
                ({ctrl.courier.speedKmh} كم/س)
              </span>
            </div>
            <div className="relative flex items-center justify-center">
              <span className="animate-ping absolute inline-flex h-12 w-12 rounded-full bg-warning-light opacity-55" />
              <div className="w-10 h-10 rounded-full bg-warning border-2 border-white text-ink flex items-center justify-center">
                <Bike className="w-5 h-5" />
              </div>
            </div>
          </div>
        </AdvancedMarker>

        {ctrl.selectedInfoMarker === 'courier' && courierMarker && (
          <InfoWindow
            anchor={courierMarker}
            onCloseClick={() => ctrl.setSelectedInfoMarker(null)}
            maxWidth={240}
          >
            <div className="text-start font-sans p-1 space-y-1 text-ink" dir="rtl">
              <div className="font-bold text-xs text-ink flex items-center justify-between gap-2">
                <span>{ctrl.courier.name}</span>
                <span className="text-[13px] text-brand font-bold">GPS مباشر</span>
              </div>
              <div className="text-[13px] text-ink-muted">{ctrl.courier.vehicle}</div>
              <div className="text-[13px] text-warning font-bold">
                📍 {ctrl.courier.currentZone}
              </div>
              <div className="text-[13px] text-ink-muted pt-1 border-t border-sand flex items-center justify-between">
                <span>المتبقي: {ctrl.distanceRemainingKm.toFixed(2)} كم</span>
                <span>الوصول: ~{ctrl.estimatedMinutes} د</span>
              </div>
            </div>
          </InfoWindow>
        )}
      </Map>

      <div className="absolute bottom-3 start-3 flex items-center gap-2 bg-ink/90 backdrop-blur-md px-3 py-1.5 rounded-[8px] border border-sand text-[13px] pointer-events-none">
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-brand"></span>
          <span className="text-slate-200 font-bold">المتجر</span>
        </div>
        <span className="text-ink-muted">•</span>
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-warning"></span>
          <span className="text-slate-200 font-bold">
            الكابتن ({ctrl.calculatedProgress}%)
          </span>
        </div>
        <span className="text-ink-muted">•</span>
        <div className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
          <span className="text-slate-200 font-bold">موقعك</span>
        </div>
      </div>
    </div>
  );
};
