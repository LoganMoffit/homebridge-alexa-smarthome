import * as O from 'fp-ts/Option';
import * as TE from 'fp-ts/TaskEither';
import { HomebridgeAPI } from 'homebridge/lib/api';
import { CapabilityState } from '../domain/alexa';
import { AlexaApiError } from '../domain/alexa/errors';
import { SmartHomeDevice } from '../domain/alexa/get-devices';
import { AlexaSmartHomePlatform } from '../platform';
import ThermostatAccessory from './thermostat-accessory';

describe('ThermostatAccessory setpoint writes', () => {
  test('should send a numeric target setpoint in heat mode', async () => {
    const { acc, setDeviceStateGraphQl } = createThermostatAccessory({
      mode: 'HEAT',
      scale: 'CELSIUS',
      target: 19.5,
    });

    await acc.handleTargetTempSet(20);

    expect(setDeviceStateGraphQl).toHaveBeenCalledWith(
      acc.device.endpointId,
      'thermostat',
      'setTargetSetpoint',
      {
        targetSetpoint: {
          value: 20,
          scale: 'CELSIUS',
        },
      },
    );
    const payload = setDeviceStateGraphQl.mock.calls[0][3] as {
      targetSetpoint: { value: unknown };
    };
    expect(typeof payload.targetSetpoint.value).toBe('number');
  });

  test('should send a numeric target setpoint in cool mode', async () => {
    const { acc, setDeviceStateGraphQl } = createThermostatAccessory({
      mode: 'COOL',
      scale: 'FAHRENHEIT',
      target: 73,
    });

    await acc.handleTargetTempSet(23);

    expect(setDeviceStateGraphQl).toHaveBeenCalledWith(
      acc.device.endpointId,
      'thermostat',
      'setTargetSetpoint',
      {
        targetSetpoint: {
          value: 73,
          scale: 'FAHRENHEIT',
        },
      },
    );
  });

  test('should send numeric heating and cooling setpoints when raising heat in auto mode', async () => {
    const { acc, setDeviceStateGraphQl } = createThermostatAccessory({
      mode: 'AUTO',
      scale: 'FAHRENHEIT',
      lower: 65,
      upper: 78,
    });

    await acc.handleHeatTempSet(20);

    expect(setDeviceStateGraphQl).toHaveBeenCalledWith(
      acc.device.endpointId,
      'thermostat',
      'setTargetSetpoint',
      {
        lowerSetpoint: {
          value: 68,
          scale: 'FAHRENHEIT',
        },
        upperSetpoint: {
          value: 78,
          scale: 'FAHRENHEIT',
        },
      },
    );
  });

  test('should send numeric heating and cooling setpoints when lowering cool in auto mode', async () => {
    const { acc, setDeviceStateGraphQl } = createThermostatAccessory({
      mode: 'AUTO',
      scale: 'CELSIUS',
      lower: 18,
      upper: 24,
    });

    await acc.handleCoolTempSet(22);

    expect(setDeviceStateGraphQl).toHaveBeenCalledWith(
      acc.device.endpointId,
      'thermostat',
      'setTargetSetpoint',
      {
        lowerSetpoint: {
          value: 18,
          scale: 'CELSIUS',
        },
        upperSetpoint: {
          value: 22,
          scale: 'CELSIUS',
        },
      },
    );
  });

  test('should surface Alexa write failures instead of caching the requested setpoint', async () => {
    const { acc, setDeviceStateGraphQl, platform } = createThermostatAccessory({
      mode: 'HEAT',
      scale: 'CELSIUS',
      target: 19.5,
    });
    setDeviceStateGraphQl.mockReturnValueOnce(
      TE.left({ message: 'BAD_REQUEST' } as AlexaApiError),
    );

    await expect(acc.handleTargetTempSet(20)).rejects.toStrictEqual(
      acc.serviceCommunicationError,
    );
    expect(
      platform.deviceStore.getCacheValue(acc.device.id, {
        featureName: 'thermostat',
        name: 'targetSetpoint',
      }),
    ).toEqual(
      O.of({
        featureName: 'thermostat',
        name: 'targetSetpoint',
        value: { value: 19.5, scale: 'CELSIUS' },
      }),
    );
  });
});

function createThermostatAccessory(options: {
  mode: 'HEAT' | 'COOL' | 'AUTO';
  scale: 'CELSIUS' | 'FAHRENHEIT';
  target?: number;
  lower?: number;
  upper?: number;
}) {
  const device: SmartHomeDevice = {
    id: 'thermostat-1',
    endpointId: 'amzn1.alexa.endpoint.thermostat-1',
    displayName: 'Thermostat',
    supportedOperations: ['setTargetSetpoint', 'setThermostatMode'],
    enabled: true,
    deviceType: 'THERMOSTAT',
    serialNumber: 'serial',
    model: 's6ed3r',
    manufacturer: 'Amazon',
  };
  const platform = new AlexaSmartHomePlatform(
    global.MockLogger,
    global.createPlatformConfig(),
    new HomebridgeAPI(),
  );
  const uuid = platform.HAP.uuid.generate(device.id);
  const platAcc = new platform.api.platformAccessory(device.displayName, uuid);
  const acc = new ThermostatAccessory(platform, device, platAcc);
  acc.configureServices();

  const states: CapabilityState[] = [
    {
      featureName: 'temperatureSensor',
      name: 'temperature',
      value: { value: 21, scale: options.scale },
    },
    {
      featureName: 'thermostat',
      name: 'thermostatMode',
      value: options.mode,
    },
  ];
  if (options.target !== undefined) {
    states.push({
      featureName: 'thermostat',
      name: 'targetSetpoint',
      value: { value: options.target, scale: options.scale },
    });
  }
  if (options.lower !== undefined) {
    states.push({
      featureName: 'thermostat',
      name: 'lowerSetpoint',
      value: { value: options.lower, scale: options.scale },
    });
  }
  if (options.upper !== undefined) {
    states.push({
      featureName: 'thermostat',
      name: 'upperSetpoint',
      value: { value: options.upper, scale: options.scale },
    });
  }
  platform.deviceStore.cache.states[device.id] = states.map((state) =>
    O.of(state),
  );

  const setDeviceStateGraphQl = jest
    .spyOn(platform.alexaApi, 'setDeviceStateGraphQl')
    .mockReturnValue(TE.of(undefined));

  return { acc, platform, setDeviceStateGraphQl };
}
