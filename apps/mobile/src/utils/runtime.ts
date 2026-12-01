import Constants from 'expo-constants';

export const isExpoGoRuntime = () => Constants.appOwnership === 'expo'
  || Constants.executionEnvironment === 'storeClient';
