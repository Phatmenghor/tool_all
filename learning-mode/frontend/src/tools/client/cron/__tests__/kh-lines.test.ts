import { expect, it } from "vitest";
import { khDeep, khText } from "../core/kh-lines";

it("translates comment prose and keeps commands, expressions and unknown lines", () => {
  const out = khText(
    [
      "# TODO: the work of the job",
      "0 2 * * * /usr/local/bin/backup.sh",
      "# /opt/docker/docker-stop.sh  (chmod 750; test it by hand first)",
      "sudo chmod 750 '/opt/app/job.sh'   # the job script: executable by owner and group, not world-writable",
      "# WARNING: this job deletes rows older than 90 days from public.events.",
      "echo 'previous run is still active'",
    ].join("\n"),
  ).split("\n");
  expect(out[0]).toBe("# TODO៖ កិច្ចការរបស់ការងារ");
  expect(out[1]).toBe("0 2 * * * /usr/local/bin/backup.sh");
  expect(out[2]).toMatch(/^# \/opt\/docker\/docker-stop\.sh {2}\(chmod 750; /);
  expect(out[3]).toMatch(/^sudo chmod 750 '\/opt\/app\/job\.sh' {3}# ស្គ្រីប/);
  expect(out[4]).toContain("public.events");
  expect(out[4]).toContain("លុបជួរ");
  expect(out[5]).toBe("echo 'previous run is still active'");
});

it("translates report values without touching keys", () => {
  expect(khDeep({ fix: ["Container image is required."], n: 1 })).toEqual({ fix: ["ត្រូវការ container image។"], n: 1 });
});
