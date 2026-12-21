"""Write (or with --check, verify) the OpenAPI contract the frontend reads.

Needs the service from ``local.py`` listening on 127.0.0.1:18082.
"""
import json
import sys
import urllib.request
from pathlib import Path

from inventory import routes

DOCS_URL = 'http://127.0.0.1:18082/v3/api-docs'
CONTRACT = Path('../frontend/src/components/free-api-contract.json')


def describe(path, method, operation):
    """Reduce one OpenAPI operation to what the frontend needs."""
    body = operation.get('requestBody', {}).get('content', {})
    return {
        'id': operation['operationId'],
        'method': method.upper(),
        'path': path,
        'description': operation['description'],
        'security': operation['security'],
        'query': [p['name'] for p in operation.get('parameters', []) if p['in'] == 'query'],
        'example': body.get('application/json', {}).get('example', {}),
        'upload': 'multipart/form-data' in body,
    }


def main():
    with urllib.request.urlopen(DOCS_URL) as response:
        spec = json.load(response)
    operations = [
        describe(path, method, operation)
        for path, methods in spec['paths'].items()
        for method, operation in methods.items()
        if 'operationId' in operation
    ]
    assert {o['method'] + ' ' + o['path'] for o in operations} == routes.keys()
    assert len({o['id'] for o in operations}) == len(operations)
    data = json.dumps(sorted(operations, key=lambda o: o['id']), indent=2)
    if '--check' in sys.argv:
        assert CONTRACT.read_text() == data, 'contract is out of date; run snapshot.py'
    else:
        CONTRACT.write_text(data)


if __name__ == '__main__':
    main()
