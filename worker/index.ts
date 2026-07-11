export interface AssetBinding {
  fetch(request: Request): Promise<Response>;
}

export interface SitesEnvironment {
  ASSETS: AssetBinding;
}

const worker = {
  fetch(request: Request, environment: SitesEnvironment): Promise<Response> {
    return environment.ASSETS.fetch(request);
  },
};

export default worker;
