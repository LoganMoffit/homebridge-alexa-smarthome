import { randomUUID } from 'crypto';
import * as E from 'fp-ts/Either';
import { constVoid } from 'fp-ts/lib/function';
import { Service } from 'hap-nodejs';
import AlexaRemote, { CallbackWithErrorAndBody } from 'alexa-remote2';
import {
  HttpError,
  InvalidResponse,
  RequestUnsuccessful,
} from '../domain/alexa/errors';
import { SmartHomeDevice } from '../domain/alexa/get-devices';
import SetDeviceStateResponse from '../domain/alexa/set-device-state';
import DeviceStore from '../store/device-store';
import { PluginLogger } from '../util/plugin-logger';
import { AlexaApiWrapper } from './alexa-api-wrapper';

jest.mock('alexa-remote2');

const alexaRemoteMocks = AlexaRemote as jest.MockedClass<typeof AlexaRemote>;

describe('setDeviceState', () => {
  test('should set state successfully', async () => {
    // given
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.executeSmarthomeDeviceAction.mockImplementationOnce(
      (_1, _2, _3, cb) =>
        cb(undefined, {
          controlResponses: [{ code: 'SUCCESS' }],
        } as SetDeviceStateResponse),
    );

    // when
    const actual = wrapper.setDeviceState(randomUUID(), 'turnOff')();

    // then
    await expect(actual).resolves.toStrictEqual(E.of(constVoid()));
  });

  test('should return HttpError given HTTP error', async () => {
    // given
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.executeSmarthomeDeviceAction.mockImplementationOnce(
      (_1, _2, _3, cb) => cb(new Error('error for setDeviceState test')),
    );

    // when
    const actual = wrapper.setDeviceState(randomUUID(), 'turnOff')();

    // then
    await expect(actual).resolves.toStrictEqual(
      E.left(
        new HttpError(
          'Error setting smart home device state. Reason: error for setDeviceState test',
        ),
      ),
    );
  });

  test('should return RequestUnsuccessful given error code in response', async () => {
    // given
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.executeSmarthomeDeviceAction.mockImplementationOnce(
      (_1, _2, _3, cb) =>
        cb(undefined, {
          errors: [{ code: 'TestError' }],
        } as SetDeviceStateResponse),
    );

    // when
    const actual = wrapper.setDeviceState(randomUUID(), 'turnOff')();

    // then
    await expect(actual).resolves.toStrictEqual(
      E.left(
        new RequestUnsuccessful(
          `Error setting smart home device state. Response: ${JSON.stringify(
            {
              errors: [{ code: 'TestError' }],
            },
            undefined,
            2,
          )}`,
          'TestError',
        ),
      ),
    );
  });
});

describe('setDeviceStateGraphQl', () => {
  test('should succeed when Alexa accepts the mutation', async () => {
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.httpsGet.mockImplementationOnce((_1, _2, cb) =>
      (cb as CallbackWithErrorAndBody)(undefined, {
        data: {
          setEndpointFeatures: {
            featureControlResponses: [
              {
                endpointId: 'endpoint-1',
                featureOperationName: 'setTargetSetpoint',
              },
            ],
            errors: [],
          },
        },
      }),
    );

    const actual = wrapper.setDeviceStateGraphQl(
      'endpoint-1',
      'thermostat',
      'setTargetSetpoint',
      {
        targetSetpoint: { value: 21, scale: 'CELSIUS' },
      },
    )();

    await expect(actual).resolves.toStrictEqual(E.right(undefined));
  });

  test('should return RequestUnsuccessful when Alexa rejects the mutation', async () => {
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    const response = {
      data: {
        setEndpointFeatures: {
          featureControlResponses: [],
          errors: [{ endpointId: 'endpoint-1', code: 'BAD_REQUEST' }],
        },
      },
    };
    mockAlexa.httpsGet.mockImplementationOnce((_1, _2, cb) =>
      (cb as CallbackWithErrorAndBody)(undefined, response),
    );

    const actual = wrapper.setDeviceStateGraphQl(
      'endpoint-1',
      'thermostat',
      'setTargetSetpoint',
      {
        targetSetpoint: { value: '21', scale: 'CELSIUS' },
      },
    )();

    await expect(actual).resolves.toStrictEqual(
      E.left(
        new RequestUnsuccessful(
          `Error setting smart home device state. Response: ${JSON.stringify(
            response,
            undefined,
            2,
          )}`,
          'BAD_REQUEST',
        ),
      ),
    );
  });

  test('should return HttpError given HTTP error', async () => {
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.httpsGet.mockImplementationOnce((_1, _2, cb) =>
      cb(new Error('graphql write failed')),
    );

    const actual = wrapper.setDeviceStateGraphQl(
      'endpoint-1',
      'thermostat',
      'setTargetSetpoint',
      {
        targetSetpoint: { value: 21, scale: 'CELSIUS' },
      },
    )();

    await expect(actual).resolves.toStrictEqual(
      E.left(
        new HttpError(
          'Error setting smart home device state. Reason: graphql write failed',
        ),
      ),
    );
  });
});

describe('getDeviceStateGraphQl', () => {
  test('should get thermostat state successfully', async () => {
    const device = createDevice();
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.httpsGet.mockImplementationOnce((_1, _2, cb) =>
      (cb as CallbackWithErrorAndBody)(undefined, {
        data: {
          endpoint: {
            features: [
              {
                name: 'thermostat',
                properties: [
                  {
                    name: 'targetSetpoint',
                    value: { value: 21, scale: 'CELSIUS' },
                  },
                ],
              },
            ],
          },
        },
      }),
    );

    const actual = await wrapper.getDeviceStateGraphQl(
      device,
      new Service.Thermostat('Thermostat'),
      false,
    )();

    expect(actual).toStrictEqual(
      E.of([
        false,
        [
          {
            featureName: 'thermostat',
            name: 'targetSetpoint',
            value: { value: 21, scale: 'CELSIUS' },
          },
        ],
      ]),
    );
  });

  test('should use cache once cache is populated', async () => {
    const device = createDevice();
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.httpsGet.mockImplementationOnce((_1, _2, cb) =>
      (cb as CallbackWithErrorAndBody)(undefined, {
        data: {
          endpoint: {
            features: [
              {
                name: 'power',
                properties: [
                  {
                    name: 'powerState',
                    powerStateValue: 'ON',
                  },
                ],
              },
            ],
          },
        },
      }),
    );

    const actual1 = await wrapper.getDeviceStateGraphQl(
      device,
      new Service.Switch('Switch'),
      false,
    )();
    const actual2 = await wrapper.getDeviceStateGraphQl(
      device,
      new Service.Switch('Switch'),
      true,
    )();

    expect(actual1).toStrictEqual(
      E.of([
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
    expect(actual2).toStrictEqual(
      E.of([
        true,
        [
          {
            featureName: 'power',
            name: 'powerState',
            value: 'ON',
          },
        ],
      ]),
    );
    expect(mockAlexa.httpsGet).toHaveBeenCalledTimes(1);
  });

  test('should return HttpError given HTTP error', async () => {
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.httpsGet.mockImplementationOnce((_1, _2, cb) =>
      cb(new Error('error for getDeviceState test')),
    );

    const actual = wrapper.getDeviceStateGraphQl(
      createDevice(),
      new Service.Thermostat('Thermostat'),
      false,
    )();

    await expect(actual).resolves.toStrictEqual(
      E.left(
        new HttpError(
          'Error getting smart home device state for Thermostat. Reason: error for getDeviceState test',
        ),
      ),
    );
  });
});

describe('getDevices', () => {
  test('should return error given empty response', async () => {
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.httpsGet.mockImplementationOnce((_1, _2, cb) =>
      (cb as CallbackWithErrorAndBody)(undefined, undefined),
    );

    const actual = wrapper.getDevices()();

    await expect(actual).resolves.toStrictEqual(
      E.left(
        new InvalidResponse(
          'No Alexa devices were found for the current Alexa account',
        ),
      ),
    );
  });

  test('should return devices from a GraphQL response', async () => {
    const wrapper = getAlexaApiWrapper();
    const mockAlexa = getMockedAlexaRemote();
    mockAlexa.httpsGet.mockImplementationOnce((_1, _2, cb) =>
      (cb as CallbackWithErrorAndBody)(undefined, {
        data: {
          endpoints: {
            items: [
              {
                id: 'amzn1.alexa.endpoint.thermostat-1',
                friendlyName: 'Thermostat',
                displayCategories: { primary: { value: 'THERMOSTAT' } },
                enablement: 'ENABLED',
                features: [
                  {
                    name: 'thermostat',
                    operations: [{ name: 'setTargetSetpoint' }],
                    properties: [
                      {
                        name: 'thermostatMode',
                        thermostatModeValue: 'HEAT',
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      }),
    );

    const actual = await wrapper.getDevices()();

    expect(actual).toStrictEqual(
      E.of([
        {
          endpointId: 'amzn1.alexa.endpoint.thermostat-1',
          id: 'thermostat-1',
          displayName: 'Thermostat',
          supportedOperations: ['setTargetSetpoint'],
          enabled: true,
          deviceType: 'THERMOSTAT',
          serialNumber: 'Unknown',
          model: 'Unknown',
          manufacturer: 'homebridge-alexa-smarthome',
        },
      ]),
    );
  });
});

function getAlexaApiWrapper(): AlexaApiWrapper {
  const log = new PluginLogger(
    global.MockLogger,
    global.createPlatformConfig(),
  );
  return new AlexaApiWrapper(
    Service,
    new AlexaRemote(),
    log,
    new DeviceStore({ cacheTTL: 30 }),
  );
}

function getMockedAlexaRemote(): jest.Mocked<AlexaRemote> {
  return alexaRemoteMocks.mock.instances[0] as jest.Mocked<AlexaRemote>;
}

function createDevice(): SmartHomeDevice {
  return {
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
}
