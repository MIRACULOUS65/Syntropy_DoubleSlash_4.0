// ─── Native Map View (iOS/Android) ──────────────────────────────────────────
import React from 'react';
import { View, StyleSheet } from 'react-native';
import MapView, { Marker, Circle } from 'react-native-maps';
import { colors } from '../styles/theme';

const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#0F1420' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0F1420' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#6B7280' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1A1F2E' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#252A3A' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#080C14' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#151A28' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#151A28' }] },
];

export default function NativeMap({ nodes, userLocation, selectedNode, onSelectNode, bestNodeId }) {
  const getMarkerColor = (node) => {
    if (node.id === bestNodeId) return colors.success;
    if (node.is_verified) return node.reputation >= 70 ? colors.success : colors.accent;
    return colors.warning;
  };

  return (
    <View style={styles.mapContainer}>
      <MapView
        style={styles.map}
        initialRegion={{
          latitude: userLocation.lat,
          longitude: userLocation.lng,
          latitudeDelta: 0.15,
          longitudeDelta: 0.15,
        }}
        customMapStyle={darkMapStyle}
      >
        <Marker
          coordinate={{ latitude: userLocation.lat, longitude: userLocation.lng }}
          title="Your Location"
          pinColor={colors.accent}
        >
          <View style={styles.userMarker}>
            <View style={styles.userMarkerOuter} />
            <View style={styles.userMarkerInner} />
            <View style={styles.userMarkerCore} />
          </View>
        </Marker>

        <Circle
          center={{ latitude: userLocation.lat, longitude: userLocation.lng }}
          radius={5000}
          strokeColor="rgba(99,102,241,0.3)"
          fillColor="rgba(99,102,241,0.04)"
          strokeWidth={1}
        />

        {nodes.map(node => (
          <Marker
            key={node.id}
            coordinate={{ latitude: node.latitude, longitude: node.longitude }}
            title={node.name}
            description={`💧 ₹${(node.liquidity / 100).toLocaleString()} • ${node.fee}% fee`}
            pinColor={getMarkerColor(node)}
            onPress={() => onSelectNode(node)}
          />
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  mapContainer: { height: 280 },
  map: { flex: 1 },
  userMarker: {
    width: 24, height: 24,
    alignItems: 'center', justifyContent: 'center',
  },
  userMarkerOuter: {
    position: 'absolute', width: 24, height: 24, borderRadius: 12,
    backgroundColor: 'rgba(99,102,241,0.2)',
  },
  userMarkerInner: {
    position: 'absolute', width: 14, height: 14, borderRadius: 7,
    backgroundColor: colors.accent,
  },
  userMarkerCore: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: colors.white,
  },
});
