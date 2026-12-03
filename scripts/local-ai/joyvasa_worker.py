"""
Long-running JoyVASA worker for AI Video Studio.

Loads the models once, then makes talking clips on request, so each clip skips the ~50 s model load.
Run with the JoyVASA folder as the working directory, using the Python that has JoyVASA's packages.

Protocol (one JSON object per line):
  stdin : {"id": "...", "reference": "img.png", "audio": "voice.wav", "output_dir": "dir", "cfg_scale": 2.0}
  stdout: {"id": "...", "ok": true, "video": "path.mp4"}  or  {"id": "...", "ok": false, "error": "..."}
  stdout: {"ready": true} once the models are loaded.
Library logs go to stderr so stdout stays clean for the protocol.
"""
import json
import os
import sys
import traceback

protocol = sys.stdout
sys.stdout = sys.stderr  # JoyVASA prints a lot; keep it away from the protocol stream


def send(obj):
    protocol.write(json.dumps(obj) + "\n")
    protocol.flush()


def main():
    sys.path.insert(0, os.getcwd())
    from src.config.argument_config import ArgumentConfig
    from src.config.inference_config import InferenceConfig
    from src.config.crop_config import CropConfig
    from src.live_portrait_wmg_pipeline import LivePortraitPipeline

    def partial_fields(target_class, kwargs):
        return target_class(**{k: v for k, v in kwargs.items() if hasattr(target_class, k)})

    # Find the face, animate it, paste it back into the whole image (stitching is required for paste-back).
    base = ArgumentConfig(animation_mode="human", flag_do_crop=True, flag_pasteback=True, flag_stitching=True, cfg_scale=2.0)
    pipeline = LivePortraitPipeline(
        inference_cfg=partial_fields(InferenceConfig, base.__dict__),
        crop_cfg=partial_fields(CropConfig, base.__dict__),
    )
    send({"ready": True})

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        job_id = None
        try:
            job = json.loads(line)
            job_id = job.get("id")
            args = ArgumentConfig(
                animation_mode="human",
                flag_do_crop=True,
                flag_pasteback=True,
                flag_stitching=True,
                reference=job["reference"],
                audio=job["audio"],
                output_dir=job["output_dir"],
                cfg_scale=float(job.get("cfg_scale", 2.0)),
            )
            video = pipeline.execute(args)
            send({"id": job_id, "ok": True, "video": video})
        except Exception as error:  # report and keep serving
            traceback.print_exc()
            message = str(error) or error.__class__.__name__
            if "NoneType" in message or "crop_info" in message:
                message = "No face was found in the image."
            send({"id": job_id, "ok": False, "error": message[:300]})


if __name__ == "__main__":
    main()
