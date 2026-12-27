import * as TE from 'fp-ts/TaskEither';
import { HomebridgeAPI } from 'homebridge/lib/api';
import { HttpError } from '../domain/alexa/errors';
import { SmartHomeDevice } from '../domain/alexa/get-devices';
import { AlexaSmartHomePlatform } from '../platform';
import LightAccessory from './light-accessory';

describe('handlePowerGet', () => {
  test('should determine power state', async () => {
    // given
    const { acc, getDeviceStateGraphQl } = createLightAccessory();
    getDeviceStateGraphQl.mockReturnValueOnce(
      TE.of([
        false,
        [
          {
            featureName: 'power',
            name: 'powerState',
            value: 'ON',
          },
        ],
      ]),
    );

    // when
    const powerState = acc.handlePowerGet();

    // then
    await expect(powerState).resolves.toBe(true);
  });

  test('should throw an error if power state not available', async () => {
    // given
    const { acc, getDeviceStateGraphQl } = createLightAccessory();
    getDeviceStateGraphQl.mockReturnValueOnce(
      TE.of([
        false,
        [
          {
            featureName: 'brightness',
            name: 'brightness',
            value: 100,
          },
        ],
      ]),
    );

    // when
    const powerState = acc.handlePowerGet();

    // then
    await expect(powerState).rejects.toStrictEqual(
      acc.serviceCommunicationError,
    );
    expect(global.MockLogger.error).toHaveBeenCalledWith(
      'test light - Get power - InvalidResponse(State not available)',
    );
  });

  test('should log API errors', async () => {
    // given
    const { acc, getDeviceStateGraphQl } = createLightAccessory();
    getDeviceStateGraphQl.mockReturnValueOnce(
      TE.left(new HttpError('bad day')),
    );

    // when
    const powerState = acc.handlePowerGet();

    // then
    await expect(powerState).rejects.toStrictEqual(
      acc.serviceCommunicationError,
    );
    expect(global.MockLogger.error).toHaveBeenCalledWith(
      'test light - Get power - HttpError(bad day)',
    );
  });
});

function createLightAccessory() {
  const device: SmartHomeDevice = {
    id: '123',
    endpointId: 'amzn1.alexa.endpoint.123',
    displayName: 'test light',
    supportedOperations: ['turnOff', 'turnOn', 'setBrightness'],
    enabled: true,
    deviceType: 'LIGHT',
    serialNumber: 'serial',
    model: 'model',
    manufacturer: 'Amazon',
  };
  const platform = new AlexaSmartHomePlatform(
    global.MockLogger,
    global.createPlatformConfig(),
    new HomebridgeAPI(),
  );
  const uuid = platform.HAP.uuid.generate(device.id);
  const platAcc = new platform.api.platformAccessory(device.displayName, uuid);
  const acc = new LightAccessory(platform, device, platAcc);
  acc.service = platAcc.addService(
    acc.Service.Lightbulb,
    acc.device.displayName,
  );
  const getDeviceStateGraphQl = jest.spyOn(
    platform.alexaApi,
    'getDeviceStateGraphQl',
  );
  return { acc, getDeviceStateGraphQl };
}
