type SetupValidationType = typeof import('../src/validations/SetupValidation').SetupValidation;
type ControllerType = typeof import('../src/Controller').Controller;

interface Modules {
  SetupValidation: SetupValidationType;
  Controller: ControllerType;
}

// src/index.ts runs on import, so load it fresh for each scenario. The modules are
// loaded inside the same isolated registry so the spies apply to what index.ts uses.
const runEntry = async (arrange: (modules: Modules) => void) => {
  jest.isolateModules(() => {
    const { SetupValidation } = require('../src/validations/SetupValidation');
    const { Controller } = require('../src/Controller');
    arrange({ SetupValidation, Controller });
    require('../src/index');
  });
  // let the promise chain in index.ts settle
  await new Promise((resolve) => setImmediate(resolve));
};

describe('index (CLI entry)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(console, 'info').mockImplementation();
    jest.spyOn(console, 'error').mockImplementation();
    process.exitCode = undefined;
  });

  afterEach(() => {
    // never leak a failing exit code into the jest process itself
    process.exitCode = undefined;
  });

  it('should leave the exit code untouched when everything succeeds', async () => {
    await runEntry(({ SetupValidation, Controller }) => {
      jest.spyOn(SetupValidation, 'loadConfig').mockResolvedValue();
      jest.spyOn(SetupValidation, 'scan').mockResolvedValue(undefined as never);
      jest.spyOn(Controller, 'run').mockImplementation();
    });

    expect(process.exitCode).toBeUndefined();
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('Badges successfully created'));
  });

  it('should set exit code 1 when the setup scan fails (e.g. missing coverage file)', async () => {
    const runSpy = jest.fn();

    await runEntry(({ SetupValidation, Controller }) => {
      jest.spyOn(SetupValidation, 'loadConfig').mockResolvedValue();
      jest.spyOn(SetupValidation, 'scan').mockRejectedValue('❌ No Coverage file found');
      jest.spyOn(Controller, 'run').mockImplementation(runSpy);
    });

    expect(process.exitCode).toBe(1);
    expect(runSpy).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('Error: ❌ No Coverage file found');
  });

  it('should set exit code 1 when loading the config fails', async () => {
    await runEntry(({ SetupValidation }) => {
      jest.spyOn(SetupValidation, 'loadConfig').mockRejectedValue('bad config');
      jest.spyOn(SetupValidation, 'scan').mockResolvedValue(undefined as never);
    });

    expect(process.exitCode).toBe(1);
  });

  it('should set exit code 1 when the controller throws', async () => {
    await runEntry(({ SetupValidation, Controller }) => {
      jest.spyOn(SetupValidation, 'loadConfig').mockResolvedValue();
      jest.spyOn(SetupValidation, 'scan').mockResolvedValue(undefined as never);
      jest.spyOn(Controller, 'run').mockImplementation(() => {
        throw new Error('boom');
      });
    });

    expect(process.exitCode).toBe(1);
    expect(console.info).not.toHaveBeenCalledWith(expect.stringContaining('Badges successfully created'));
  });
});
