-- Additive template release. Existing restaurant settings and publications are unchanged.
INSERT OR IGNORE INTO template_releases(template_id,version,name,supported_features_json)
 SELECT 'italian-editorial',1,'Italian editorial',supported_features_json
 FROM template_releases WHERE template_id='classic' AND version=2;
