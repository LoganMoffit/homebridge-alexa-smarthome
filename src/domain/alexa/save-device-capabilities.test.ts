import { extractRangeFeatures } from './save-device-capabilities';
import { Endpoint, SmartHomeDevice } from './get-devices';

describe('extractRangeCapabilities', () => {
  test('should work', () => {
    // given
    const endpoint = {
      id: 'amzn1.alexa.endpoint.12345678-abcd-1234-1234-098765432101',
      friendlyName: 'Air Quality Monitor',
      features: [
        {
          name: 'range',
          instance: '9',
          properties: [
            {
              name: 'rangeValue',
              rangeValue: {
                value: 42,
              },
            },
          ],
          configuration: {
            friendlyName: {
              value: {
                text: 'Indoor Air Quality',
              },
            },
          },
        },
      ],
    } as Endpoint;
    const device = {
      id: '12345678-abcd-1234-1234-098765432101',
      endpointId: endpoint.id,
      displayName: 'Air Quality Monitor',
      supportedOperations: [],
      enabled: true,
      deviceType: 'AIR_QUALITY_MONITOR',
      serialNumber: 'Unknown',
      model: 'Unknown',
      manufacturer: 'Amazon',
    } as SmartHomeDevice;

    // when
    const actual = extractRangeFeatures([[endpoint, device]]);

    // then
    expect(actual).toStrictEqual({
      '12345678-abcd-1234-1234-098765432101': {
        'Indoor Air Quality': {
          featureName: 'range',
          instance: '9',
          rangeName: 'Indoor Air Quality',
        },
      },
    });
  });
});
