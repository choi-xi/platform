import { ref } from 'vue';
import { layers, type Layer } from './newMockData';

export const platformLayers = ref<Layer[]>([...layers]);
