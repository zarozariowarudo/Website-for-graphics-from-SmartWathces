const url = "http://192.168.0.100:8000"
const telemetry_types = ["tempHome", "tempOutdoor", "humidityHome", "humidityOutdoor"]

function getTelemetry(telemetry_type_idx, start, end) {
  const params = new URLSearchParams({
    telemetry_type: telemetry_types[telemetry_type_idx],
    start,
    end,
  });

  return fetch(`${url}/getTelemetry?${params}`)
    .then((response) => {
      if (!response.ok) throw new Error("Response error");
      return response.json();
    })
    .then((data) => {
      return data
    })
    .catch((e) => {
      throw new Error(`Error: ${e}`);
    })
}
